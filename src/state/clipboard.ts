/**
 * Copies text that is still being made. Safari lets a page copy only while
 * the click that asked for it is being handled, which is over by the time
 * the text is there: so the clipboard is handed a promise of the text, right
 * away. A browser that takes no promise gets the text once it is made.
 */
export async function copyWhenMade(text: Promise<string>, clipboard: Pick<Clipboard, 'write' | 'writeText'> = navigator.clipboard): Promise<void> {
  const blob = text.then((made) => new Blob([made], { type: 'text/plain' }));
  // told of below, by the text itself
  blob.catch(() => undefined);
  try {
    await clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
  } catch {
    await clipboard.writeText(await text);
  }
}
