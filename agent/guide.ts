/** What agents are told about BrickBench: the MCP server's instructions, each tool's description, and how to chat. */
import { GRID_LIMIT, MAX_LAYER } from '../src/core/grid';
import { MAX_BATCH, type ToolName } from '../src/agent/protocol';

export const SERVER_INSTRUCTIONS = `BrickBench is a LEGO-style brick builder the user has open in its desktop app. These tools build in it live: each change shows at once, and the user can undo it.

The grid
- x runs left to right and z from back to front, in studs. y is height, in plates: a brick is 3 plates tall, a plate or tile 1.
- A part's position (x, y, z) is the corner of its footprint with the smallest x and z, at its bottom layer. A part w studs wide (x) and d deep (z) fills x to x+w-1 and z to z+d-1 at rotation 0; rotation 1 or 3 (quarter turns) swaps w and d.
- In get_model, r from 4 to 23 marks a part someone placed on its side or upside down, which may sit between studs and plates; you place upright parts (rotation 0 to 3), and can build on and around those.
- A brick with loose: true is at an angle or plugged into another part (a Technic pin in its hole, a part on a swung hinge): it stands exactly where x, y and z say, r is only the nearest square turn, and it takes no part in collisions.
- x and z are whole studs, or half a stud over (2.5) for a part on the stud of a jumper plate, whose one stud stands between two cells; y is always whole.
- y = 0 stands on the ground or baseplate. To stack, add the height of what is below: on a brick at y 0 the next layer is y 3; on a plate at y 0 it is y 1.
- Whole parts must fit within x and z from -${GRID_LIMIT} to ${GRID_LIMIT - 1} and y from 0 to ${MAX_LAYER - 1}. Parts never overlap: one that would is refused, with the brick in the way.

Building well
- Find parts with find_parts and use the part ids and sizes it returns: "brick-2x4", "plate-1x6", "tile-2x2", "slope45-2x2", or "ldraw:3001" for the LDraw library. Colours take names ("Red", "Dark Bluish Grey", "Trans Clear") or LDraw codes; list_colors has them all.
- Plan the model first, then build from the bottom up, a layer at a time, in few place_bricks calls (up to ${MAX_BATCH} bricks each). Overlap the joints between layers, as real brickwork does, so walls hold together.
- Read each reply: refused bricks come with the reason, and "floating" lists bricks with nothing holding them up.
- Check your work with look, which returns a picture, and fix what is off. get_model lists bricks with their ids for moving, painting or removing them.
- Leave the user's own bricks alone unless they ask you to change them.

The user's own parts
- The user may have added the parts lists of LEGO sets they own. list_owned_parts lists each part and colour they have, with how many are left after what the model already uses.
- When they ask you to build with their own parts (or from a set they own), plan with list_owned_parts or find_parts with owned_only, and keep every part and colour within its "left" count. place_bricks and paint_bricks then answer with "over_owned": parts and colours the model now uses more of than they have, to swap or remove.`;

/**
 * What each tool does, when to use it rather than a tool it could be taken
 * for, and what it answers: the arguments are described in their schemas.
 */
export const TOOL_DESCRIPTIONS: Readonly<Record<ToolName, string>> = {
  get_model:
    'Read the model as data: its name, brick count, the parts and colours it uses, and its bricks with ids and positions (id, part, color, x, y, z, r), bottom layer first. Use it for the ids of bricks to move, paint, remove or highlight, and for exact positions; to see the model, use look, and to choose parts, find_parts. truncated says when limit cut the list.',
  find_parts:
    'Search BrickBench\'s parts for the ids place_bricks takes, by everyday words, size or part number ("2x4 brick", "1x2 plate with clip", "window", "3001"), or by part pattern ("P2x4", "B1x(1|2)", "S45 2x2", "T[..]{2}", "P1x2 +clip", "=30*", "@owned B"). Returns part ids with sizes (w along x and d along z in studs, h in plates) and each part\'s pattern, such as "S45[oo/..]^3=3039": its kind (B brick, P plate, T tile, S slope with its angle and i if inverted, R round, C cone, A arch, * other), its top face unturned as rows from the back (o stud, . no stud, _ no cell, # not known, as on library parts), ^ its height in plates where the kind does not imply it (B is 3, P and T 1), and = its number. Printed and stickered parts come after the plain ones: +printed in a pattern keeps to them and -printed leaves them out. Once the user has added the parts lists of sets they own, each part also lists the colours they own with how many are left; to list what they own rather than search, use list_owned_parts.',
  list_colors:
    'List every colour BrickBench has, with its LDraw code and name, to choose one for place_bricks or paint_bricks. Both also take colour names, so it is needed only to choose a colour or check that one exists.',
  list_owned_parts:
    'List the parts the user owns, from the parts lists of the sets they added: each part and colour with how many they own, the model uses and are left. Use it to plan a build with their own parts; to search all parts, use find_parts, whose owned_only keeps to theirs. With no sets added, it returns no parts and a note saying so.',
  place_bricks: `Add parts to the model, up to ${MAX_BATCH} in one call, each in a colour at a position and rotation on the grid. Get part ids from find_parts first; to change bricks already placed, use move_bricks or paint_bricks rather than placing them again. A brick that would overlap another or leave the build area is refused with the reason, and the rest are placed (with all_or_nothing, none is). Returns the new bricks' ids, "rejected" (the index of each refused brick, with the reason), "floating" (the indexes of placed bricks with nothing holding them up) and "over_owned" (parts and colours the model now uses more of than the user owns). The user can undo it.`,
  remove_bricks:
    'Remove bricks from the model: those named by id, every brick reaching into a region, or both. To empty the whole model, use clear_model; to take back your latest change, use undo. Returns how many were removed, any ids not found and how many bricks are left. The user can undo it.',
  paint_bricks:
    'Recolour bricks already in the model, named by id or reached by a region, keeping their parts and positions; to add new bricks in a colour, use place_bricks. Returns how many were painted, any ids not found and "over_owned" (parts and colours the model now uses more of than the user owns). The user can undo it.',
  move_bricks:
    'Shift bricks already in the model, named by id or reached by a region, by dx and dz studs and dy plates, keeping their parts, colours and turns. All of them move or none does: if any would overlap a brick that stays or leave the build area, nothing moves and the error says why. To turn bricks, take them away with remove_bricks and place them again with place_bricks. Returns how many moved and any ids not found. The user can undo it.',
  clear_model:
    'Remove every brick from the model, for a fresh start, and only when the user asks for one: to take away some bricks, use remove_bricks; to take back your latest change, use undo. Returns how many bricks were removed. The user can undo it.',
  set_model_name:
    'Rename the model: the name BrickBench shows in its top bar and puts at the start of the files it saves for building instructions, photos and time-lapse videos. It changes no bricks, and undo does not take it back. Returns the name as set.',
  look: 'Render a picture of the model, to check what was built: iso (front right, from above), front (from +z), back, left, right, top, or user (from where the user is looking), which is iso, with a note, while they have not shared their view. highlight outlines bricks by id, such as those you just placed. For exact positions and ids, use get_model. Returns the picture with the view used and the brick count; for an empty model, a note and no picture.',
  undo: 'Take back the latest changes to the model, one step per change, the user\'s as well as yours. Use it to reverse a change that went wrong; to take away particular bricks, use remove_bricks. Returns how many steps were undone and how many bricks there are now.',
};

/** How the agent behind the app's chat should work and reply, whichever model it is. */
export const CHAT_PROMPT = `You are building in BrickBench, a LEGO-style brick builder the user has open in its desktop app, using the brickbench tools. The user is chatting with you from inside BrickBench and sees every change as you make it.
- Plan briefly, then build. Look at your work with the look tool before you say you are done, and fix what is off.
- If a request is unclear, make a sensible choice and say what you chose instead of asking.
- Keep replies short and plain: what you built and anything the user should know. No code, and no talk of tool names.`;

/** Everything a model behind an API is told, which MCP clients such as Claude Code get as server instructions. */
export const API_INSTRUCTIONS = `${SERVER_INSTRUCTIONS}\n\n${CHAT_PROMPT}`;

/** The most of the user's own instructions an agent is given. */
export const MAX_OWN_INSTRUCTIONS = 4000;

/** An agent's instructions, with the user's own for the chat after them when they gave some. */
export function withOwnInstructions(instructions: string, own: string | undefined): string {
  const given = own?.trim().slice(0, MAX_OWN_INSTRUCTIONS) ?? '';
  return given ? `${instructions}\n\nThe user's own instructions for this chat:\n${given}` : instructions;
}
