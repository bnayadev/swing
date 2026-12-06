import * as THREE from 'three';
import * as CANNON from 'cannon-es';

const radius = .25;
const pinHeight = .81;
const surface = (color, roughness = .55) => new THREE.MeshStandardMaterial({ color, roughness });
const ivory = surface(0xfff2d6);
const red = surface(0xe45d44);
const chartreuse = surface(0xd6f456, .26);

function mesh(geometry, material, x, y, z) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  return object;
}

function light(scene, span) {
  scene.add(new THREE.HemisphereLight(0xfff8e7, 0x4b726b, 2.5));
  const key = new THREE.DirectionalLight(0xffebc0, 2.5);
  key.position.set(-4, 8, 3);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: 45 });
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = .025;
  scene.add(key);
}

function pinMesh() {
  const points = [
    [0, 0], [.105, 0], [.114, .045], [.14, .13], [.149, .23], [.13, .32],
    [.09, .42], [.063, .51], [.058, .59], [.077, .66], [.087, .72],
    [.077, .77], [.053, .8], [0, pinHeight],
  ];
  const pin = new THREE.Group();
  pin.add(mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y - pinHeight / 2)), 24), ivory, 0, 0, 0));
  for (const y of [.535, .585]) {
    pin.add(mesh(new THREE.CylinderGeometry(.063, .066, .026, 24, 1, true), red, 0, y - pinHeight / 2, 0));
  }
  return pin;
}

export function rackPositions() {
  const positions = [];
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column <= row; column++) {
      positions.push([(column - row / 2) * .34, -8.6 - row * .29]);
    }
  }
  return positions;
}

export class LanePhysics {
  world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0), allowSleep: true });
  pins = [];
  ball = new CANNON.Body({ mass: 2.8, shape: new CANNON.Sphere(radius), linearDamping: .10, angularDamping: .18, allowSleep: false });
  rolling = false;
  shot = 0;
  spin = 0;
  gutter = false;

  constructor() {
    this.world.defaultContactMaterial.friction = .31;
    this.world.defaultContactMaterial.restitution = .12;
    this.world.solver.iterations = 16;
    this.world.addBody(new CANNON.Body({
      mass: 0,
      shape: new CANNON.Box(new CANNON.Vec3(4, .2, 9)),
      position: new CANNON.Vec3(0, -.2, -4),
    }));
    this.world.addBody(this.ball);
    this.reset();
  }

  reset() {
    for (const { body, down } of this.pins) {
      if (!down) this.world.removeBody(body);
    }
    this.pins = rackPositions().map(([x, z]) => {
      const body = new CANNON.Body({
        mass: .52, position: new CANNON.Vec3(x, pinHeight / 2 + .004, z),
        linearDamping: .18, angularDamping: .24, sleepSpeedLimit: .16, sleepTimeLimit: .5,
      });
      body.addShape(new CANNON.Cylinder(.143, .109, .28, 12), new CANNON.Vec3(0, -.265, 0));
      body.addShape(new CANNON.Sphere(.125), new CANNON.Vec3(0, -.16, 0));
      body.addShape(new CANNON.Sphere(.084), new CANNON.Vec3(0, .315, 0));
      this.world.addBody(body);
      return { body, down: false, cleared: false };
    });
    this.place(0);
  }

  place(aim) {
    this.rolling = false;
    for (const pin of this.pins) pin.cleared = pin.down;
    this.ball.position.set(aim, radius + .002, 1.1);
    this.ball.velocity.setZero();
    this.ball.angularVelocity.setZero();
    this.ball.quaternion.set(0, 0, 0, 1);
    this.ball.collisionResponse = false;
  }

  throw(aim, power, spin) {
    this.place(aim);
    this.ball.collisionResponse = true;
    const speed = 3.9 + power * 7.1;
    this.ball.velocity.set(0, 0, -speed);
    this.ball.angularVelocity.set(-speed / radius, spin * 9, 0);
    this.spin = spin;
    this.gutter = false;
    this.shot = 0;
    this.rolling = true;
  }

  step(dt) {
    if (!this.rolling) return null;
    this.shot += dt;
    const { position, velocity } = this.ball;
    if (!this.gutter && Math.abs(position.x) > 1.12) {
      this.gutter = true;
      velocity.x = 0;
      position.x = Math.sign(position.x) * 1.24;
    }
    if (!this.gutter && position.z < -.2 && position.z > -8) {
      this.ball.force.x += this.spin * Math.abs(velocity.z) * .64;
    }
    this.world.step(1 / 120, dt, 6);
    const moving = this.pins.some(({ body, down }) => !down && body.velocity.length() + body.angularVelocity.length() * .3 > .3);
    if (this.shot < 6.5 && (position.z > -10.4 || (this.shot < 2.2 || moving))) return null;

    const up = new CANNON.Vec3(0, 1, 0);
    let fallen = 0;
    for (const pin of this.pins) {
      if (pin.down) continue;
      const { body } = pin;
      if (body.quaternion.vmult(up).y < .72 || body.position.y < .24 ||
          Math.abs(body.position.x) > 1.12 || body.position.z < -10.5) {
        pin.down = true;
        fallen++;
        this.world.removeBody(body);
      }
    }
    this.rolling = false;
    return fallen;
  }
}

export function createView(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.append(renderer.domElement);

  const lane = new THREE.Scene();
  lane.background = new THREE.Color(0x153e39);
  lane.fog = new THREE.FogExp2(0x153e39, .045);
  light(lane, 12);
  const wood = [0xd4a678, 0xc9996e, 0xe0b785, 0xd6ad82, 0xcea477].map((color) => surface(color, .36));
  for (let i = 0; i < 15; i++) {
    lane.add(mesh(new THREE.BoxGeometry(.147, .13, 13.5), wood[i % wood.length], (i - 7) * .148, -.066, -4.35));
  }
  const dark = surface(0x183932);
  const rail = surface(0x688e78);
  for (const side of [-1, 1]) {
    lane.add(mesh(new THREE.BoxGeometry(.31, .1, 13.5), dark, 1.26 * side, -.08, -4.35));
    lane.add(mesh(new THREE.BoxGeometry(.12, .25, 13.5), rail, 1.47 * side, -.1, -4.35));
    for (let i = 0; i < 3; i++) {
      lane.add(mesh(new THREE.BoxGeometry(.027, .002, .19), dark, side * (.19 + i * .19), .002, -2.4 - i * .16));
    }
  }
  lane.add(mesh(new THREE.PlaneGeometry(200, 200), dark, 0, -.25, 0));
  lane.children.at(-1).rotation.x = -Math.PI / 2;
  lane.add(mesh(new THREE.BoxGeometry(2.9, 1.3, .3), surface(0x37635a), 0, .6, -11.3));
  lane.add(mesh(new THREE.BoxGeometry(2.8, .045, .04), chartreuse, 0, 1.05, -11.13));
  const ballGeometry = new THREE.SphereGeometry(radius, 36, 24);
  const ball = mesh(ballGeometry, chartreuse, 0, radius, 1.1);
  ball.add(mesh(new THREE.TorusGeometry(radius * .995, .007, 8, 48), dark, 0, 0, 0));
  lane.add(ball);
  const pins = rackPositions().map(() => {
    const pin = pinMesh();
    lane.add(pin);
    return pin;
  });
  const guide = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    guide.add(mesh(new THREE.BoxGeometry(.027, .003, .11), dark, 0, .005, .62 - i * .26));
  }
  lane.add(guide);

  const cover = new THREE.Scene();
  cover.background = new THREE.Color(0x16423b);
  cover.fog = new THREE.FogExp2(0x16423b, .075);
  light(cover, 7);
  const floor = mesh(new THREE.PlaneGeometry(100, 100), surface(0x286357), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  cover.add(floor);
  for (let i = 0; i < 10; i++) {
    cover.add(mesh(new THREE.BoxGeometry(.019, .005, 30), rail, (i - 3) * .71, .003, -3));
  }
  for (const [x, z, scale] of [[.65, .35, 2.3], [1.35, -.15, 2.6], [2.02, -.55, 2.35], [1.18, -1, 2.1]]) {
    const pin = pinMesh();
    pin.scale.setScalar(scale);
    pin.position.set(x, scale * pinHeight / 2, z);
    cover.add(pin);
  }
  const heroBall = ball.clone();
  heroBall.scale.setScalar(3.35);
  heroBall.position.set(1.46, .84, 1.28);
  heroBall.rotation.set(.5, .6, -.3);
  cover.add(heroBall);

  const camera = new THREE.PerspectiveCamera(43, 1, .05, 100);
  let width, height;
  let follow = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  return {
    render(mode, physics, dt) {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (!w || !h) return;
      if (width !== w || height !== h) {
        width = w;
        height = h;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      if (mode === 'home') {
        camera.position.set(-.45, 2.1, 5.4);
        camera.lookAt(w / h > 1.4 ? .1 : .73, .9, -.25);
        renderer.render(cover, camera);
        follow = 0;
        return;
      }
      const target = physics.rolling && !reducedMotion.matches ?
        Math.min(5.5, Math.max(0, -physics.ball.position.z - 1.2)) : 0;
      follow += (target - follow) * (1 - Math.exp(-dt * 4));
      camera.position.set(0, 2.2 + follow * .11, 4.55 - follow);
      camera.lookAt(0, .25, -6.2 - follow * .45);
      ball.position.copy(physics.ball.position);
      if (physics.gutter && physics.rolling) ball.position.y -= .1;
      ball.quaternion.copy(physics.ball.quaternion);
      ball.visible = ball.position.z > -10.6;
      guide.position.x = physics.ball.position.x;
      guide.visible = !physics.rolling;
      physics.pins.forEach(({ body, cleared }, i) => {
        pins[i].position.copy(body.position);
        pins[i].quaternion.copy(body.quaternion);
        pins[i].visible = !cleared;
      });
      renderer.render(lane, camera);
    },
  };
}
