import { allotStock, ownedCounts } from '../core/inventory/stock';
import { toLDraw, slugify } from '../core/io/ldraw';
import { parseDocument, serializeDocument, type ParsedDocument, type Result } from '../core/io/modelFile';
import { OPEN_ACCEPT, openableKind } from '../core/io/openable';
import { buildPartsList, partsListCsv } from '../core/io/partsList';
import { createIdFactory } from '../core/model/ids';
import { getPart } from '../core/parts/catalog';
import { getEngine } from '../editor/engineRegistry';
import { cottageSample } from '../samples/cottage';
import { editorStore } from './editorStore';
import { pickFile, saveBlob, saveText } from './files';
import { inventory } from './inventory';
import { leaveOpenModel } from './leaveModel';
import { partLibrary, usesLibraryParts } from './library';
import { settleOpenModel } from './openModel';
import { bricksOf } from './selectors';
import { discardBackup, readBackup } from './sessionBackup';
import { whileOpening } from './startScreen';

/** Largest model file we will read. */
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MODEL_EXTENSION = '.brickbench.json';
/** Bytes enough to tell a file's kind when its name does not. */
const SNIFF_BYTES = 64;
const importIds = createIdFactory('f');

function state() {
  return editorStore.getState();
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong';
}

export function saveModelFile(): void {
  const { name, history, settings, toast } = state();
  saveText(serializeDocument({ name, model: history.present, settings }), `${slugify(name)}${MODEL_EXTENSION}`, 'application/json', 'Model saved to your downloads.', toast);
}

/** Parses a model, loading the LDraw library first if it uses library parts (or they would be dropped). */
export async function parseModelText(text: string): Promise<Result<ParsedDocument>> {
  if (usesLibraryParts(text)) await partLibrary.load();
  return parseDocument(text, getPart, importIds);
}

/** Puts an opened model in the editor, framed, saying so and passing on any warnings. */
export function showDocument(parsed: ParsedDocument, message: string): void {
  const { loadDocument, toast } = state();
  loadDocument(parsed.doc);
  // the whole of it is where it came from: this part joins the saved models only if it is built on
  if (parsed.skippedBricks > 0) settleOpenModel(editorStore);
  getEngine()?.frameAll();
  toast(message, 'success');
  for (const warning of parsed.warnings) toast(warning, 'info');
}

/** File › Open: a BrickBench model, an LDraw model (.ldr, .mpd) or a BrickLink Studio file (.io). */
export async function openModelFile(): Promise<void> {
  const file = await pickFile(OPEN_ACCEPT);
  if (file) await openGivenFile(file);
}

/** Opens a model file: one picked, dropped on the window, or handed over by the desktop app. */
export async function openGivenFile(file: File): Promise<void> {
  try {
    await whileOpening(file.name, () => readModelFile(file));
  } catch (error: unknown) {
    state().toast(`Could not read the file: ${errorMessage(error)}`, 'error');
  }
}

async function readModelFile(file: File): Promise<void> {
  const { toast } = state();
  const kind = openableKind(file.name, new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer()));
  if (kind !== 'brickbench') {
    // the importer and zip.js load only when an LDraw or Studio file is opened
    const { openLDrawModel } = await import('./ldrawOpen');
    await openLDrawModel(file, kind, { editor: editorStore, library: partLibrary, confirm: leaveOpenModel });
    return;
  }
  if (file.size > MAX_FILE_BYTES) {
    toast('That file is too large to be a BrickBench model.', 'error');
    return;
  }
  const result = await parseModelText(await file.text());
  if (!result.ok) {
    toast(result.error, 'error');
    return;
  }
  if (!(await leaveOpenModel(`Open “${result.value.doc.name}”?`))) return;
  showDocument(result.value, `Opened “${result.value.doc.name}”.`);
}

/** Opens the copy kept when the last session could not be restored in full. */
export async function recoverEarlierSession(): Promise<void> {
  const { toast } = state();
  const text = readBackup();
  if (text === null) {
    discardBackup();
    toast('There is no earlier session to recover.', 'info');
    return;
  }
  const result = await parseModelText(text);
  if (!result.ok) {
    toast(`The earlier session could not be opened: ${result.error}`, 'error');
    return;
  }
  if (!(await leaveOpenModel('Open your earlier session?'))) return;
  showDocument(result.value, `Recovered “${result.value.doc.name}”.`);
  if (result.value.skippedBricks === 0) discardBackup();
  else toast('Some bricks still could not be restored, so the copy is kept for another try.', 'error');
}

export async function newModel(): Promise<void> {
  if (!(await leaveOpenModel('Start a new model?'))) return;
  state().newModel();
  getEngine()?.resetView();
}

export async function openSample(): Promise<void> {
  if (!(await leaveOpenModel('Open the sample cottage?'))) return;
  const { loadDocument, toast } = state();
  loadDocument(cottageSample(importIds));
  // it can be opened again at any time, so it joins the saved models only once it changes
  settleOpenModel(editorStore);
  getEngine()?.frameAll();
  toast('Opened the sample cottage. Have a look around, then make it your own.', 'success');
}

export function exportLDrawFile(): void {
  const { name, history, toast } = state();
  const { text, skipped } = toLDraw(name, history.present, getPart);
  saveText(text, `${slugify(name)}.ldr`, 'text/plain', 'Exported LDraw file.', toast);
  if (skipped > 0) toast(`${skipped === 1 ? '1 brick has' : `${skipped} bricks have`} no LDraw part, so the LDraw file leaves ${skipped === 1 ? 'it' : 'them'} out.`, 'info');
}

export function exportPartsCsv(): void {
  const { name, history, toast } = state();
  const rows = buildPartsList(bricksOf(history.present), getPart);
  const { lists } = inventory.store.getState();
  // with the user's sets added, the list says how many of each they have and still need
  const csv = partsListCsv(lists.length > 0 ? allotStock(rows, ownedCounts(lists), getPart) : rows);
  saveText(csv, `${slugify(name)}-parts.csv`, 'text/csv', 'Parts list downloaded.', toast);
}

export async function exportGlbFile(): Promise<void> {
  const { name, toast } = state();
  const engine = getEngine();
  if (!engine) {
    toast('The 3D view is not ready yet.', 'error');
    return;
  }
  try {
    saveBlob(await engine.exportGlb(name), `${slugify(name)}.glb`, 'Exported glTF model.', toast);
  } catch (error: unknown) {
    toast(`glTF export failed: ${errorMessage(error)}`, 'error');
  }
}

export async function exportImage(): Promise<void> {
  const { name, toast } = state();
  const engine = getEngine();
  if (!engine) {
    toast('The 3D view is not ready yet.', 'error');
    return;
  }
  try {
    saveBlob(await engine.capturePng(), `${slugify(name)}.png`, 'Image saved.', toast);
  } catch (error: unknown) {
    toast(`Could not capture the view: ${errorMessage(error)}`, 'error');
  }
}
