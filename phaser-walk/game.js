// --- Баланс (легко менять) ---
var PLAYER_DAMAGE = 5;
var BALL_HP = 10;
var WAVE_MIN = 2;
var WAVE_MAX = 3;
var BALL_RADIUS = 18;
var HIT_RADIUS = BALL_RADIUS + 6;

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

    // Подпись — в левом верхнем углу, чтобы не пересекаться со счётчиком по центру
    this.add.text(16, 16, 'Phaser 3 prototype', {
      fontFamily: 'sans-serif', fontSize: '20px', color: '#ffffff'
    }).setAlpha(0.7).setScrollFactor(0).setDepth(10000);

    this.sparks = this.add.particles(0, 0, 'dot', {
      speed: { min: 150, max: 380 },
      lifespan: 400,
      scale: { start: 1, end: 0 },
      gravityY: 600,
      emitting: false
    }).setDepth(4000);

    // Красные частицы для лопнувшего шарика
    this.popSparks = this.add.particles(0, 0, 'dot', {
      speed: { min: 120, max: 320 },
      lifespan: 450,
      scale: { start: 1.4, end: 0 },
      tint: 0xe53935,
      gravityY: 300,
      emitting: false
    }).setDepth(4000);

    // Счётчик лопнутых шариков (поверх всего, не двигается с камерой)
    this.popped = 0;
    this.counterIcon = this.add.image(W / 2 - 36, 56, 'ball').setScale(0.75)
      .setScrollFactor(0).setDepth(10000);
    this.counterText = this.add.text(W / 2 - 14, 56, '× 0', {
      fontFamily: 'sans-serif', fontSize: '32px', fontStyle: 'bold',
      color: '#ffffff', stroke: '#000000', strokeThickness: 5
    }).setOrigin(0, 0.5).setScrollFactor(0).setDepth(10000);

    this.balls = [];
    this.waveTimer = null;
    this.spawnWave();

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
    // Шарик: красный круг с тенью снизу и бликом сверху
    var R = BALL_RADIUS, S = R * 2 + 4;
    tex('ball', S, S, function (g) {
      g.fillStyle(0xb71c1c, 1); g.fillCircle(S / 2, S / 2, R);
      g.fillStyle(0xe53935, 1); g.fillCircle(S / 2 - 2, S / 2 - 2, R - 3);
      g.fillStyle(0xffffff, 0.55); g.fillEllipse(S / 2 - R * 0.35, S / 2 - R * 0.45, R * 0.8, R * 0.45);
    });
    g.destroy();
  },

  // --- Шарики ---

  // Шарик = Container в точке на земле (x, gy); сам круг и полоска HP — над ней.
  makeBall: function (x, gy) {
    var R = BALL_RADIUS;
    var img = this.add.image(0, -R, 'ball');
    var bar = this.add.graphics();
    var ball = this.add.container(x, gy, [img, bar]);
    ball.img = img; ball.bar = bar;
    ball.hp = BALL_HP;
    ball.alive = true;
    ball.cx = x; ball.cy = gy - R;     // центр круга (для попаданий)
    ball.setDepth(gy).setScale(0);
    this.drawHpBar(ball);

    this.tweens.add({ targets: ball, scale: 1, duration: 250, ease: 'Back.Out' });
    this.tweens.add({ targets: img, scale: 1.08, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    return ball;
  },

  drawHpBar: function (ball) {
    var w = 40, h = 6, x = -w / 2, y = -BALL_RADIUS * 2 - 14;
    var k = Math.max(ball.hp, 0) / BALL_HP;
    ball.bar.clear();
    ball.bar.fillStyle(0x222222, 0.85); ball.bar.fillRect(x - 1, y - 1, w + 2, h + 2);
    ball.bar.fillStyle(k > 0.5 ? 0x43a047 : 0xe53935, 1); ball.bar.fillRect(x, y, w * k, h);
  },

  spawnWave: function () {
    this.waveTimer = null;
    var n = Phaser.Math.Between(WAVE_MIN, WAVE_MAX), h = this.hero;
    var xMin = 40, xMax = W - 40;
    for (var i = 0; i < n; i++) {
      var best = null, bestScore = -1;
      for (var a = 0; a < 30; a++) {
        var p = { x: Phaser.Math.Between(xMin, xMax), y: Phaser.Math.Between(Y_MIN, Y_MAX) };
        // запас до ближайшего препятствия относительно требуемой дистанции
        var score = Phaser.Math.Distance.Between(p.x, p.y, h.x, h.y) / 100;
        this.balls.forEach(function (b) {
          score = Math.min(score, Phaser.Math.Distance.Between(p.x, p.y, b.x, b.y) / 80);
        });
        if (score > bestScore) { best = p; bestScore = score; }
        if (score >= 1) break;     // все условия выполнены
      }
      // если за 30 попыток не нашли — берём самую свободную позицию (ослабленное условие)
      this.balls.push(this.makeBall(best.x, best.y));
    }
  },

  // Живой шарик, центр которого не дальше HIT_RADIUS от точки (x, y)
  ballAt: function (x, y) {
    var found = null, bestD = HIT_RADIUS;
    this.balls.forEach(function (b) {
      var d = Phaser.Math.Distance.Between(x, y, b.cx, b.cy);
      if (b.alive && d <= bestD) { found = b; bestD = d; }
    });
    return found;
  },

  hitBall: function (ball) {
    ball.hp -= PLAYER_DAMAGE;
    this.drawHpBar(ball);

    // короткая белая вспышка и «сжатие»
    ball.img.setTintFill(0xffffff);
    this.time.delayedCall(70, function () { if (ball.img.active) ball.img.clearTint(); });
    this.tweens.add({ targets: ball, scaleX: 0.85, scaleY: 1.12, duration: 60, yoyo: true });

    if (ball.hp <= 0) this.popBall(ball);
  },

  popBall: function (ball) {
    ball.alive = false;
    Phaser.Utils.Array.Remove(this.balls, ball);
    this.tweens.killTweensOf([ball, ball.img]);
    this.tweens.add({
      targets: ball, scale: 1.4, alpha: 0, duration: 150,
      onComplete: function () { ball.destroy(); }   // вместе с полоской HP
    });
    this.popSparks.explode(Phaser.Math.Between(8, 12), ball.cx, ball.cy);

    this.popped += 1;
    this.counterText.setText('× ' + this.popped);
    this.tweens.add({ targets: this.counterIcon, scale: 0.75 * 1.3, duration: 90, yoyo: true });

    if (this.balls.length === 0 && !this.waveTimer) {
      this.waveTimer = this.time.delayedCall(400, this.spawnWave, [], this);
    }
  },

  floatText: function (x, y, str, color) {
    var t = this.add.text(x, y, str, {
      fontFamily: 'sans-serif', fontSize: '36px', fontStyle: 'bold',
      color: color, stroke: '#000000', strokeThickness: 6
    }).setOrigin(0.5).setDepth(4500);
    this.tweens.add({
      targets: t, y: y - 80, alpha: 0, duration: 600, ease: 'Quad.easeOut',
      onComplete: function () { t.destroy(); }
    });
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

  // Цель: t.x/t.y — точка на земле (куда подходить), t.hx/t.hy — точка удара.
  onClick: function (px, py) {
    var t, ball = this.ballAt(px, py);
    if (ball) {
      t = { x: ball.x, y: ball.y, hx: ball.cx, hy: ball.cy };
    } else {
      t = this.clampPoint(px, py);
      t.hx = t.x; t.hy = t.y - BALL_RADIUS;
    }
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
          onComplete: function () { this.impact(t); }, callbackScope: this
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

  // Момент удара: урон только если в точке удара есть живой шарик
  impact: function (t) {
    var x = t.hx, y = t.hy, ball = this.ballAt(x, y);

    if (ball) {
      var flash = this.add.circle(x, y, 18, 0xffffff, 0.9).setDepth(4000);
      this.tweens.add({
        targets: flash, scale: 3.2, alpha: 0, duration: 200,
        onComplete: function () { flash.destroy(); }
      });
      this.sparks.explode(14, x, y);
      this.cameras.main.shake(80, 0.005);
      this.floatText(x, y - 50, '-' + PLAYER_DAMAGE, '#ffe14d');
      this.hitBall(ball);
    } else {
      this.floatText(x, y - 40, 'Промах', '#c8c8c8');
    }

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
