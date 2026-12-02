var W = 720, H = 1280, GROUND_Y = 1080, SPEED = 160, MARGIN = 60;

var WalkScene = {
  create: function () {
    // Небо (градиент) и земля
    var bg = this.add.graphics();
    bg.fillGradientStyle(0x4a90d9, 0x4a90d9, 0xbfe3ff, 0xbfe3ff, 1);
    bg.fillRect(0, 0, W, GROUND_Y);
    bg.fillStyle(0x5b8c3a, 1);
    bg.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    bg.fillStyle(0x3f6b26, 1);
    bg.fillRect(0, GROUND_Y, W, 12);

    // Персонаж: тело, голова, две ноги
    var g = this.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0x333366, 1);
    g.fillRect(22, 90, 14, 40);  // левая нога
    g.fillRect(44, 90, 14, 40);  // правая нога
    g.fillStyle(0xd9534f, 1);
    g.fillRoundedRect(14, 40, 52, 56, 10); // тело
    g.fillStyle(0xf5d0a9, 1);
    g.fillCircle(40, 22, 22);    // голова
    g.fillStyle(0x000000, 1);
    g.fillCircle(50, 18, 3);     // глаз (смотрит вправо)
    g.generateTexture('hero', 80, 130);
    g.destroy();

    this.hero = this.add.image(W / 2, GROUND_Y, 'hero').setOrigin(0.5, 1);
    this.dir = 1;
    this.target = null;
    this.walkTime = 0;

    this.add.text(W / 2, 30, 'Phaser 3 prototype', {
      fontFamily: 'sans-serif', fontSize: '24px', color: '#ffffff'
    }).setOrigin(0.5, 0).setAlpha(0.8);

    this.input.on('pointerdown', function (p) {
      this.target = Phaser.Math.Clamp(p.worldX, MARGIN, W - MARGIN);
    }, this);
  },

  update: function (time, delta) {
    var dt = delta / 1000, h = this.hero;

    if (this.target !== null) {
      var dx = this.target - h.x;
      if (Math.abs(dx) < 4) {
        h.x = this.target;
        this.target = null;
      } else {
        this.dir = dx > 0 ? 1 : -1;
      }
    }

    h.x += this.dir * SPEED * dt;
    if (this.target === null) {
      if (h.x >= W - MARGIN) { h.x = W - MARGIN; this.dir = -1; }
      if (h.x <= MARGIN) { h.x = MARGIN; this.dir = 1; }
    }

    h.setFlipX(this.dir < 0);

    // Покачивание при ходьбе
    this.walkTime += dt;
    h.y = GROUND_Y - Math.abs(Math.sin(this.walkTime * 10)) * 8;
  }
};

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#111111',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: WalkScene
});
