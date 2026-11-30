# UIUnited

**A lightweight component-based UI management framework for Bloxd.io.**

UIUnited provides a simple way to compose and maintain player UI elements using individually identified components instead of repeatedly replacing entire client options.

## Features

- Component-based UI management
- Independent UI collections for each supported client option
- Per-player component storage
- Automatic UI updates after mutations
- Component insertion, removal, replacement, and retrieval
- Support for strings and `CustomTextStyling` arrays
- Interception of legacy UI APIs

## Installation

Import the exported UI instance:

```js
import { UI } from "./uiunited.js";
```

UIUnited exports a pre-instantiated `UI` object.

## Supported UI options

Each supported option has its own `maintained` instance.

| Property | Client option |
|---|---|
| `UI.middleTextLower` | `middleTextLower` |
| `UI.middleTextUpper` | `middleTextUpper` |
| `UI.middleTextTop` | `middleTextTop` |
| `UI.RightInfoText` | `RightInfoText` |
| `UI.crosshairText` | `crosshairText` |

Each instance maintains its own components and player data.

## Component format

A component consists of:

- **ID:** A unique identifier within that player's UI collection.
- **Content:** A string or an array of `CustomTextStyling` entries.

For example:

```js
UI.middleTextLower.array.append(
    myId,
    "greeting",
    "Welcome!"
);
```

You can also provide custom text styling:

```js
UI.middleTextLower.array.append(
    myId,
    "score",
    [
        { str: "Score: ", style: { color: "white" } },
        { str: "100", style: { color: "orange" } }
    ]
);
```

## Player lifecycle

Each player needs an initialized component collection before components can be added.

### `array.onPlayerJoin(myId)`

Initializes the player's component storage.

```js
UI.middleTextLower.array.onPlayerJoin(myId);
```

### `array.onPlayerLeave(myId)`

Deletes the player's stored components.

```js
UI.middleTextLower.array.onPlayerLeave(myId);
```

Call these from your corresponding player lifecycle callbacks.

## Component management

All component management methods are available through the `.array` property.

### `array.append(myId, id, content)`

Adds a component to the end of the collection.

```js
UI.middleTextLower.array.append(
    myId,
    "notification",
    "You received an item!"
);
```

If the ID already exists, its content is updated instead of creating a duplicate.

### `array.unshift(myId, id, content)`

Adds a component to the beginning of the collection.

```js
UI.middleTextLower.array.unshift(
    myId,
    "important",
    "IMPORTANT!"
);
```

Existing component indices are updated automatically.

### `array.set(myId, id, content)`

Replaces the content of an existing component.

```js
UI.middleTextLower.array.set(
    myId,
    "notification",
    "Notification updated!"
);
```

Attempting to update an unknown ID logs an error.

### `array.get(myId, id)`

Returns the content associated with a component ID.

```js
const content = UI.middleTextLower.array.get(
    myId,
    "notification"
);
```

### `array.has(myId, id)`

Checks whether a component ID exists.

```js
if (UI.middleTextLower.array.has(myId, "notification")) {
    // Component exists.
}
```

Returns a boolean.

### `array.remove(myId, id)`

Removes a component by ID.

```js
UI.middleTextLower.array.remove(
    myId,
    "notification"
);
```

Returns `true` if the component was removed, otherwise `false`.

Indices of remaining components are updated automatically.

### `array.setRaw(myId, index, id, content)`

Directly assigns a component at a specified array index.

```js
UI.middleTextLower.array.setRaw(
    myId,
    0,
    "header",
    "Welcome"
);
```

This is a lower-level method. It does not perform duplicate-ID checks or rebuild the index map for components displaced at the target index.

## UI updates

UIUnited automatically flushes changes after:

- `append`
- `unshift`
- `set`
- `setRaw`
- `remove`

The collection is combined and sent to the corresponding client option using the original `api.setClientOption`.

### `get(myId)`

Returns the complete combined content for a player.

```js
const content = UI.middleTextLower.get(myId);
```

### `flush(myId)`

Manually sends the current combined content to the client.

```js
UI.middleTextLower.flush(myId);
```

You generally do not need to call `flush()` after using the component mutation methods because they already flush automatically.

## Component ordering

Components are rendered in their array order.

The default separator between components is a newline (`"\n"`).

For example:

```js
UI.middleTextLower.array.append(myId, "first", "First line");
UI.middleTextLower.array.append(myId, "second", "Second line");
```

Produces the equivalent combined content:

```js
[
    "First line",
    "\n",
    "Second line"
]
```

The
