import * as THREE from 'three';
import * as CANNON from 'cannon-es';

const radius = .25;
const pinHeight = .81;
const surface = (color, roughness = .55) => new THREE.MeshStandardMaterial({ color, roughness });
const ivory = surface(0xfff2d6);
const red = surface(0xe45d44);


function mesh(geometry, material, x, y, z) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  return object;
}

export function pinMesh() {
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


