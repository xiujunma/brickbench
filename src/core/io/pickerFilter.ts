/** What tells one device from another: the browser's `navigator`. */
export type PickerDevice = Pick<Navigator, 'userAgent' | 'maxTouchPoints'>;

/** The type every file has: a filter that leaves nothing out. */
export const ANY_FILE = 'application/octet-stream';

/** An iPhone or iPad, in any browser. An iPad says it is a Mac, but no Mac has a touch screen. */
function isIPhoneOrIPad({ userAgent, maxTouchPoints }: PickerDevice): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes('Macintosh') && maxTouchPoints > 1);
}

/**
 * The file picker's filter, as this device can use it. iPhones and iPads
 * ignore the endings they have no type for, such as .io and .ldr, and then
 * grey those files out (https://bugs.webkit.org/show_bug.cgi?id=34442), so
 * there any file can be chosen, and opening it says when it is a wrong one.
 */
export function pickerFilter(accept: string, device: PickerDevice): string {
  return isIPhoneOrIPad(device) ? ANY_FILE : accept;
}
