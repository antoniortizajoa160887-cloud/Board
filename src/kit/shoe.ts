/** Where cards come from and go to: the dealing shoe and the tray for played cards. */
import * as THREE from 'three';
import { CARD_H, CARD_W, CardMesh, Pile } from './cards';
import { gold, paint, fan } from './paint';
import { box, goldMetal, lacquer, matte, sheet, sweep } from './shapes';

/** A lacquered box with a slanted front out of which the cards slide. */
export class Shoe extends THREE.Group {
  /** Where a card leaves the shoe, in the space of the table. */
  readonly mouth = new THREE.Vector3();

  constructor(x: number, z: number, readonly turn = 0.5, size = 1, color = '#1b1030') {
    super();
    const side = new THREE.Shape();
    side.moveTo(-0.6, 0); side.lineTo(0.42, 0); side.lineTo(0.42, 0.05); side.lineTo(0.1, 0.36); side.lineTo(-0.6, 0.44); side.closePath();
    const w = CARD_W + 0.12;
    const body = new THREE.ExtrudeGeometry(side, { depth: w, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2 });
    body.rotateY(-Math.PI / 2);
    body.translate(w / 2, 0.02, 0);
    const mesh = new THREE.Mesh(body, lacquer(color, 0.22));
    const lip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.035, 0.06), goldMetal());
    lip.position.set(0, 0.42, 0.1);
    const foot = new THREE.Mesh(sweep(box(w + 0.05, 1.1, 0.03, 2, 0, -0.09), [[0, 0.03], [0.014, 0.018], [0.016, 0]]), goldMetal());
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, 0.62), new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.1, map: paint(320, 264, (g, pw, ph) => {
      g.fillStyle = '#182058'; g.fillRect(0, 0, pw, ph);
      g.strokeStyle = gold(g, 0, 0, pw, ph); g.lineWidth = 7; g.strokeRect(12, 12, pw - 24, ph - 24);
      g.lineWidth = 2.5; g.strokeRect(24, 24, pw - 48, ph - 48);
      g.lineWidth = 6; fan(g, pw / 2, ph - 30, 24, ph - 80, Math.PI, Math.PI * 2, 13);
      g.beginPath(); g.arc(pw / 2, ph - 30, ph - 76, Math.PI, 0); g.stroke();
    }) }));
    plate.rotation.set(-Math.PI / 2 + 0.115, 0, 0);
    plate.position.set(0, 0.446, -0.26);
    // The next card already looks out.
    const next = new CardMesh(null, false);
    next.position.set(0, 0.19, 0.36);
    next.rotation.order = 'YXZ';
    next.rotation.x = 0.79;
    next.scale.setScalar(0.94);
    for (const m of [mesh, lip, foot, plate]) { m.castShadow = m.receiveShadow = true; this.add(m); }
    this.add(next);
    this.position.set(x, 0, z);
    this.rotation.y = turn;
    this.scale.setScalar(size);
    this.mouth.set(0, 0.12, 0.62).multiplyScalar(size).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).add(this.position);
  }
}

/** The tray for played cards. */
export class Tray extends THREE.Group {
  readonly pile = new Pile(0);
  constructor(x: number, z: number, readonly turn = -0.5, readonly size = 1) {
    super();
    const o = box(CARD_W + 0.12, CARD_H + 0.12, 0.04, 3);
    const wall = new THREE.Mesh(sweep(o, [[-0.03, 0.0], [-0.03, 0.1], [0.01, 0.1], [0.012, 0]]), lacquer('#1b1030', 0.22));
    const rim = new THREE.Mesh(sweep(o, [[-0.045, 0.098], [-0.03, 0.116], [0.008, 0.116], [0.024, 0.098]]), goldMetal());
    for (const m of [wall, rim]) { m.castShadow = m.receiveShadow = true; this.add(m); }
    const bed = new THREE.Mesh(sheet(o, 0.008), matte('#141a4a'));
    bed.receiveShadow = true;
    this.pile.position.y = 0.01;
    this.add(bed, this.pile);
    this.position.set(x, 0, z);
    this.rotation.y = turn;
    this.scale.setScalar(size);
  }
  add1(n = 1) { this.pile.setCount(Math.min(60, this.pile.count + n)); }
}
