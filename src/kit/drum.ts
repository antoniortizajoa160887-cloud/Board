/** A friend who watches from a small lacquered drum beside a standing game. */
import * as THREE from 'three';
import { warm, type CharacterId } from '../engine/assets';
import type { Ctx } from '../games/registry';
import { Host } from './host';
import { satin } from './shapes';

export async function onDrum(ctx: Ctx, who: CharacterId, x: number, color = '#16246e', turn = -16, z = -0.2): Promise<Host> {
  await warm(who);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.62, 40), new THREE.MeshStandardMaterial({ color, roughness: 0.35 })), rim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.04, 10, 60), satin('#cf9a48'));
  drum.position.set(x, -0.31, z); rim.position.set(x, 0, z); rim.rotation.x = Math.PI / 2;
  const host = await Host.seat(ctx, who, { x, z, turn, size: 3.1, sink: 0, lean: 0, bubble: [0, 3.4] });
  ctx.root.add(drum, rim);
  return host;
}
