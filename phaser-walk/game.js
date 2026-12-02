var W = 720, H = 1280;
var GROUND_TOP = 960;                 // верхняя граница полосы земли
var Y_MIN = 1010, Y_MAX = 1240;       // где могут стоять ноги персонажа
var MARGIN = 60;
var IDLE_SPEED = 160, WALK_SPEED = 250;
var HIT_DIST = 60, LUNGE = 15, IDLE_DELAY = 1500;
var ARM_REST = 80, ARM_BACK = -100, ARM_HIT = 60;

// Методы сцены; ниже они подключаются к классу WalkScene
var sceneMethods = {
  create: function () {
    // --- Фон: небо (градиент) и полоса земли ---
    var bg = this.add.graphics().setDepth(0);
    bg.fillGradientStyle(0x4a90d9, 0x4a90d9, 0xbfe3ff, 0xbfe3ff, 1);
    bg.fillRect(0, 0, W, GROUND_TOP);
    bg.fillGradientStyle(0x4f7f31, 0x4f7f31, 0x6a9f43, 0x6a9f43, 1);
    bg.fillRect(0, GROUND_TOP, W, H - GROUND_TOP);
    bg.fillStyle(0x3f6b26, 1);
    bg.fillRect(0, GROUND_TOP, W, 10);

    this.makeTextures();
    this.hero = this.makeHero(W / 2, 1100);

    this.add.text(W / 2, 30, 'Phaser 3 prototype', {
      fontFamily: 'sans-serif', fontSize: '24px', color: '#ffffff'
    }).setOrigin(0.5, 0).setAlpha(0.8).setDepth(5000);

    this.sparks = this.add.particles(0, 0, 'dot', {
      speed: { min: 150, max: 380 },
      lifespan: 400,
      scale: { start: 1, end: 0 },
      gravityY: 600,
      emitting: false
    }).setDepth(4000);

    this.state = 'idle';      // idle | walk | attack
    this.dir = 1;             // куда смотрит персонаж: 1 вправо, -1 влево
    this.stepPhase = 0;
    this.target = null;       // {x, y} текущая цель
    this.marker = null;
    this.queued = null;       // отложенный клик во время атаки
    this.moveTween = null;
    this.idleTimer = null;

    this.input.on('pointerdown', function (p) {
      this.onClick(p.worldX, p.worldY);
    }, this);
  },

  // Маленькие текстуры для каждой части персонажа и для частиц
  makeTextures: function () {
    var g = this.make.graphics({ x: 0, y: 0, add: false });
    function tex(key, w, h, draw) { g.clear(); draw(g); g.generateTexture(key, w, h); }

    tex('leg', 14, 42, function (g) {
      g.fillStyle(0x333366, 1); g.fillRect(0, 0, 14, 36);
      g.fillStyle(0x222222, 1); g.fillRect(0, 34, 14, 8);
    });
    tex('body', 52, 58, function (g) {
      g.fillStyle(0xd9534f, 1); g.fillRoundedRect(0, 0, 52, 58, 10);
      g.fillStyle(0x8b2f2c, 1); g.fillRect(0, 44, 52, 6);
    });
    tex('head', 44, 44, function (g) {
      g.fillStyle(0xf5d0a9, 1); g.fillCircle(22, 22, 22);
      g.fillStyle(0x000000, 1); g.fillCircle(32, 18, 3);
    });
    // Рука нарисована "вперёд" (вправо), левый край = плечо; в кулаке палка-меч
    tex('arm', 104, 20, function (g) {
      g.fillStyle(0xd9534f, 1); g.fillRect(0, 4, 20, 12);      // рукав
      g.fillStyle(0xf5d0a9, 1); g.fillRect(20, 5, 14, 10);     // предплечье
      g.fillCircle(36, 10, 7);                                 // кулак
      g.fillStyle(0x6b4a2b, 1); g.fillRect(40, 0, 6, 20);      // гарда
      g.fillStyle(0xcfd6dd, 1); g.fillRect(46, 6, 54, 8);      // клинок
      g.fillTriangle(100, 6, 100, 14, 104, 10);
    });
    tex('dot', 8, 8, function (g) {
      g.fillStyle(0xffffff, 1); g.fillCircle(4, 4, 4);
    });
    g.destroy();
  },

  // Персонаж = Container. (0,0) контейнера — точка между стопами.
  makeHero: function (x, y) {
    var legL = this.add.image(-10, -42, 'leg').setOrigin(0.5, 0);
    var legR = this.add.image(10, -42, 'leg').setOrigin(0.5, 0);

    // Корпус вращается вокруг бёдер (y = -40)
    var torso = this.add.container(0, -40);
    var body = this.add.image(0, 0, 'body').setOrigin(0.5, 1);
    var head = this.add.image(0, -58, 'head').setOrigin(0.5, 0.85);
    var arm = this.add.image(2, -46, 'arm').setOrigin(0, 0.5).setAngle(ARM_REST); // origin = плечо
    torso.add([body, head, arm]);

    var hero = this.add.container(x, y, [legR, legL, torso]);
    hero.legL = legL; hero.legR = legR; hero.torso = torso; hero.arm = arm;
    hero.setDepth(y);
    return hero;
  },

  clampPoint: function (x, y) {
    return {
      x: Phaser.Math.Clamp(x, MARGIN, W - MARGIN),
      y: Phaser.Math.Clamp(y, Y_MIN, Y_MAX)
    };
  },

  face: function (tx) {
    if (tx !== this.hero.x) this.dir = tx > this.hero.x ? 1 : -1;
    this.hero.scaleX = this.dir;
  },

  showMarker: function (x, y) {
    if (this.marker) this.marker.destroy();
    this.marker = this.add.ellipse(x, y, 46, 18).setStrokeStyle(3, 0xffe14d).setDepth(y - 1);
    this.tweens.add({ targets: this.marker, scaleX: 1.15, scaleY: 1.15, duration: 300, yoyo: true, repeat: -1 });
  },

  onClick: function (px, py) {
    var t = this.clampPoint(px, py);
    this.showMarker(t.x, t.y);

    if (this.state === 'attack') {   // очередь из одного клика
      this.queued = t;
      return;
    }
    this.goTo(t);
  },

  goTo: function (t) {
    if (this.idleTimer) { this.idleTimer.remove(); this.idleTimer = null; }
    if (this.moveTween) { this.moveTween.stop(); this.moveTween = null; }
    this.target = t;
    var h = this.hero;

    if (Phaser.Math.Distance.Between(h.x, h.y, t.x, t.y) <= HIT_DIST + 2) {
      this.attack();
      return;
    }

    // Встаём на дистанции удара с той стороны, откуда подходим
    var side = h.x <= t.x ? -1 : 1;
    var sx = Phaser.Math.Clamp(t.x + side * HIT_DIST, MARGIN / 2, W - MARGIN / 2);
    var dist = Phaser.Math.Distance.Between(h.x, h.y, sx, t.y);

    this.state = 'walk';
    this.face(t.x);
    this.moveTween = this.tweens.add({
      targets: h,
      x: sx,
      y: t.y,
      duration: dist / WALK_SPEED * 1000,
      ease: 'Linear',
      onComplete: function () { this.moveTween = null; this.attack(); },
      callbackScope: this
    });
  },

  attack: function () {
    var h = this.hero, t = this.target, arm = h.arm, torso = h.torso;
    this.state = 'attack';
    this.face(t.x);
    var d = this.dir;

    this.tweens.chain({
      tweens: [
        { // замах: рука назад, корпус отклоняется
          targets: arm, angle: ARM_BACK, duration: 120, ease: 'Quad.easeOut',
          onStart: function () {
            this.tweens.add({ targets: torso, angle: -10, duration: 120 });
          }, callbackScope: this
        },
        { // удар: рука вперёд, выпад
          targets: arm, angle: ARM_HIT, duration: 80, ease: 'Quad.easeIn',
          onStart: function () {
            this.tweens.add({ targets: torso, angle: 8, duration: 80 });
            this.tweens.add({ targets: h, x: h.x + d * LUNGE, duration: 80, yoyo: true, ease: 'Quad.easeOut' });
          },
          onComplete: function () { this.impact(t.x, t.y); }, callbackScope: this
        },
        { // возврат руки
          targets: arm, angle: ARM_REST, duration: 220, delay: 60, ease: 'Quad.easeInOut',
          onStart: function () {
            this.tweens.add({ targets: torso, angle: 0, duration: 220 });
          }, callbackScope: this
        }
      ],
      onComplete: this.afterAttack,
      callbackScope: this
    });
  },

  impact: function (x, y) {
    var flash = this.add.circle(x, y - 30, 18, 0xffffff, 0.9).setDepth(4000);
    this.tweens.add({
      targets: flash, scale: 3.2, alpha: 0, duration: 200,
      onComplete: function () { flash.destroy(); }
    });

    this.sparks.explode(14, x, y - 30);
    this.cameras.main.shake(80, 0.005);

    var dmg = this.add.text(x, y - 70, String(Phaser.Math.Between(10, 99)), {
      fontFamily: 'sans-serif', fontSize: '40px', fontStyle: 'bold',
      color: '#ffe14d', stroke: '#000000', strokeThickness: 6
    }).setOrigin(0.5).setDepth(4500);
    this.tweens.add({
      targets: dmg, y: dmg.y - 80, alpha: 0, duration: 600, ease: 'Quad.easeOut',
      onComplete: function () { dmg.destroy(); }
    });

    // Маркер убираем после удара, если за это время не появилась новая цель
    if (this.marker && !this.queued) { this.marker.destroy(); this.marker = null; }
  },

  afterAttack: function () {
    this.target = null;
    if (this.queued) {
      var q = this.queued;
      this.queued = null;
      this.goTo(q);
      return;
    }
    this.state = 'pause';     // стоим ~1.5 с, затем снова idle
    this.idleTimer = this.time.delayedCall(IDLE_DELAY, function () {
      this.idleTimer = null;
      this.state = 'idle';
    }, [], this);
  },

  update: function (time, delta) {
    var dt = delta / 1000, h = this.hero;

    if (this.state === 'idle') {
      h.x += this.dir * IDLE_SPEED * dt;
      if (h.x >= W - MARGIN) { h.x = W - MARGIN; this.dir = -1; }
      if (h.x <= MARGIN) { h.x = MARGIN; this.dir = 1; }
      h.scaleX = this.dir;
    }

    // Шаги: ноги навстречу друг другу, корпус подпрыгивает
    if (this.state === 'idle' || this.state === 'walk') {
      this.stepPhase += dt * (this.state === 'walk' ? 14 : 11);
      var s = Math.sin(this.stepPhase);
      h.legL.angle = s * 28;
      h.legR.angle = -s * 28;
      h.torso.y = -40 - Math.abs(s) * 6;
    } else {
      h.legL.angle *= 0.8;
      h.legR.angle *= 0.8;
      h.torso.y += (-40 - h.torso.y) * 0.2;
    }

    h.setDepth(h.y);
  }
};

class WalkScene extends Phaser.Scene {}
Object.assign(WalkScene.prototype, sceneMethods);

var game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#111111',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: WalkScene
});
