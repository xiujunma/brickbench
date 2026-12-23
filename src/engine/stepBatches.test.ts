import { describe, expect, it } from 'bun:test';
import type { InstancedMesh } from 'three';
import type { Brick } from '../core/model/types';
import { getPart } from '../core/parts/catalog';
import { BrickBatches } from './brickBatches';
import { GeometryCache } from './geometryCache';
import { MaterialLibrary } from './materials';
import { updateStepBatches } from './stepBatches';

const brick = (id: string, y: number, colorId = 4): Brick => ({ id, partId: 'brick-2x4', colorId, x: 0, y, z: 0, r: 0 });

describe('drawing a building step', () => {
  it('leaves out the studs the parts it adds cover, unless they can be seen through', () => {
    const geometries = new GeometryCache(getPart);
    const materials = new MaterialLibrary();
    const batches = { built: new BrickBatches(geometries, materials, getPart), added: new BrickBatches(geometries, materials, getPart, 'highlight') };
    const studs = (of: BrickBatches): number => (of.group.children as InstancedMesh[]).filter((mesh) => mesh.geometry === geometries.stud()).reduce((sum, mesh) => sum + mesh.count, 0);

    updateStepBatches(batches, [brick('low', 0)], [], getPart);
    expect([studs(batches.built), studs(batches.added)]).toEqual([8, 0]);
    updateStepBatches(batches, [brick('low', 0)], [brick('high', 3)], getPart);
    expect([studs(batches.built), studs(batches.added)]).toEqual([0, 8]);
    // clear glass
    updateStepBatches(batches, [brick('low', 0)], [brick('high', 3, 47)], getPart);
    expect([studs(batches.built), studs(batches.added)]).toEqual([8, 8]);
  });
});
