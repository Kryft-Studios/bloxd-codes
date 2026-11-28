# Quest Framework Documentation

**A modular quest management framework for Bloxd.io**

## Table of Contents

1. [Overview](#1-overview)
2. [Architecture](#2-architecture)
3. [Installation and Setup](#3-installation-and-setup)
4. [Creating a Quest](#4-creating-a-quest)
5. [Quest Generators](#5-quest-generators)
6. [Heartbeat Callbacks](#6-heartbeat-callbacks)
7. [Waiter](#7-waiter)
8. [Quest Lifecycle](#8-quest-lifecycle)
9. [Quest Registry](#9-quest-registry)
10. [Quest Backpack](#10-quest-backpack)
11. [Persistence](#11-persistence)
12. [API Reference](#12-api-reference)
13. [Warnings and Errors](#13-warnings-and-errors)
14. [Complete Example](#14-complete-example)
15. [Cinematic Example](#15-a-cinematic-example)
---

## 1. Overview

Quest Framework provides an infrastructure for creating, managing and executing quests in Bloxd.

It handles:

- Quest execution and lifecycle management.
- Generator-based sequential logic.
- Player-specific quest state.
- Event-driven heartbeat functions.
- Quest completion and termination.
- Unlocking and switching quests.
- Persistent player progression.
- Shop and sidebar integration.

The framework is designed to keep quest definitions separate from the systems managing them.

You define what a quest does. The framework handles its execution.

## 2. Architecture

The framework contains three main components.

### Quest

The runtime engine.

Responsible for:
- Running quest generators.
- Managing active quest instances.
- Dispatching heartbeat callbacks.
- Handling quest termination.
- Managing player-specific waiters.

### QuestRegistry

The quest definition registry.

Responsible for:
- Storing quest definitions.
- Retrieving registered quests.
- Assigning quests to players.

### QuestBackpack

The player progression manager.

Responsible for:
- Unlocking quests.
- Tracking the currently selected quest.
- Switching between quests.
- Removing quests.
- Saving and loading player progression.
- Managing the quest shop and sidebar.

### How they interact

```text
          QuestRegistry
          /           \
         /             \
      Quest         QuestBackpack
       |                  |
       |                  |
   Execution          Player data
   Generators         Shop UI
   Heartbeats         Sidebar
   Lifecycle          Persistence
```

## 3. Installation and Setup

Import the three exports:

```js
import {Quest, QuestRegistry, QuestBackpack} from "./quest-fmwk.js"
```

### Initialize callbacks

```js
Quest.z_assignWCCbks()
```

This creates the callback handlers declared in `Quest.willCallbacks`.

**Call this once during initialization**, before assigning quests.

If you add more callback names to `willCallbacks`, initialize them before using those callbacks.

### Initialize the backpack hook

```js
QuestBackpack.loadWC()
```

This connects the framework's quest termination hook to the backpack.

It allows completed quests to be removed from the player's unlocked quest list.

Call it once during initialization.

### Connect Bloxd callbacks

```js
onPlayerJoin = QuestBackpack.onPlayerJoin.bind(QuestBackpack)

onPlayerLeave = QuestBackpack.onPlayerLeave.bind(QuestBackpack)

onPlayerBoughtShopItem = QuestBackpack.onPlayerBoughtShopItem.bind(QuestBackpack)

onPlayerPressedButton = QuestBackpack.onPlayerPressedButton.bind(QuestBackpack)

tick = () => {
    Quest.tick()
    QuestBackpack.tick()
}
```

**Important:** The framework does not automatically register Bloxd callbacks. You must connect them yourself.

### Connecting heartbeat events

For example, to use `onPlayerChat`:

```js
function onPlayerChat(myId, message){
    Quest.callbacks.onPlayerChat.fn(myId, message)
}
```

The heartbeat dispatcher must be called for the corresponding event to reach active quests.

If you already have an `onPlayerChat` handler, integrate the dispatcher into it rather than replacing your existing logic.

## 4. Creating a Quest

Quests are registered through:

```js
QuestRegistry.quests["quest_id"] = {
    name: "My Quest",
    description: "Complete something interesting.",
    icon: undefined,

    begin: function*(myId){
        // Quest startup logic
    },

    heartbeat: {
        callback: "onPlayerChat",

        fn(myId, waiter, playerId, message){
            // Event handling
        }
    },

    end(myId){
        // Cleanup logic
    }
}
```

### Quest properties

| Property | Type | Required | Description |
|---|---|---|---|
| `name` | String / CustomTextStyling | Yes | Quest display name |
| `description` | String / CustomTextStyling | Yes | Quest description |
| `icon` | String | No | Quest icon |
| `begin` | Generator function | Yes | Runs when the quest starts |
| `heartbeat` | Object | Yes | Event handling configuration |
| `end` | Function | No | Cleanup function |

### Heartbeat properties

| Property | Type | Description |
|---|---|---|
| `callback` | UserCallbacks | Event used to trigger the heartbeat |
| `fn` | Function | Heartbeat handler |
| `precheck` | Function | Checks whether the player has already completed the quest |
| `noKillWhenDone` | Boolean | Prevents automatic termination when `waiter.killed` becomes true |

## 5. Quest Generators

The `begin` function is a generator.

Generators allow quest logic to execute sequentially across ticks.

Example:

```js
QuestRegistry.quests["example"] = {
    name: "Example Quest",
    description: "A generator demonstration.",

    begin: function*(myId){
        api.sendMessage(myId, "Quest started!")

        yield

        api.sendMessage(myId, "The generator resumed!")

        yield

        api.sendMessage(myId, "Generator finished!")
    },

    heartbeat: {
        callback: "onPlayerChat",
        fn(){}
    }
}
```

Each `yield` pauses execution until the next framework tick.

The framework calls `.next()` on active generators.

When a generator finishes, its background execution is marked as finished. **This does not automatically complete or remove the quest.**

The heartbeat remains active until the quest is terminated.

### Generator errors

Generator execution is fenced. Errors are logged instead of escaping the framework.

If a generator throws, its execution is treated as finished.

## 6. Heartbeat Callbacks

Heartbeats allow quests to respond to Bloxd events.

For example, a quest can listen for player chat messages.

```js
heartbeat: {
    callback: "onPlayerChat",

    fn(actualId, waiter, playerId, message){
        if(actualId !== playerId)return

        if(message === "complete"){
            api.sendMessage(playerId, "Quest completed!")
            waiter.killed = true
        }
    }
}
```

### Understanding the arguments

The heartbeat receives:

1. `actualId`: The ID of the player whose quest is running.
2. `waiter`: The current quest's player-specific state.
3. Remaining arguments: The original Bloxd callback arguments.

For `onPlayerChat(myId, message)`, the heartbeat receives:

```js
fn(actualId, waiter, myId, message)
```

The first player ID is the player whose quest is being evaluated. The second is the player associated with the original event.

Always check the IDs when an event should only affect its originating player.

### Multiple callback types

You can configure different callback types:

```js
willCallbacks = [
    "onPlayerChat",
    "onPlayerClick"
]
```

Then initialize them:

```js
Quest.z_assignWCCbks()
```

Each registered callback receives its own dispatcher:

```js
Quest.callbacks.onPlayerChat.fn(myId, message)
Quest.callbacks.onPlayerClick.fn(myId, x, y, z)
```

Use the actual argument signatures of the corresponding Bloxd callbacks.

## 7. Waiter

Every active quest receives its own `Waiter` instance.

The waiter is passed to heartbeat functions.

### Built-in properties

| Property | Type | Default | Description |
|---|---|---|---|
| `killed` | Boolean | `false` | Signals that the quest should terminate |
| `questCompletable` | Boolean | `false` | Allows the player to manually end the quest through the backpack UI |

### Custom state

Waiters can also store custom properties.

Example:

```js
fn(actualId, waiter, myId, message){
if(actualId !== myId)return

waiter.points = (waiter.points ?? 0) + 1

if(waiter.points >= 3){
waiter.killed = true
}
}
```

This is useful for storing player-specific quest progress without maintaining separate global objects.

### killed vs questCompletable

These properties serve different purposes.

- `killed = true`: Requests automatic quest termination unless `noKillWhenDone` is enabled.
- `questCompletable = true`: Enables the manual End Quest button in the backpack.

Setting one does not automatically set the other.

## 8. Quest Lifecycle

A typical quest lifecycle:

```text
       Assign Quest
             |
             v
          Precheck
          /      \
       True      False
        |          |
   Skip Begin   Begin Quest
        |          |
   onQuestKilled   v
        |       Generator
        |          |
        |       Heartbeat
        |          |
        |       Completion
        |          |
        |       Termination
        |          |
        +----------+
```

### begin(myId)

Called when the quest starts.

Returns a generator that the framework executes over subsequent ticks.

### precheck(myId)

Optional function.

If it returns `true`, the quest is not started. Instead, the framework invokes `onQuestKilled`.

This is useful for preventing players from repeating already-completed quests.

Example:

```js
heartbeat: {
    callback: "onPlayerChat",

    precheck(myId){
        return api.getPlayerDbValue(myId, "completed_example") === true
    },

    fn(){}
}
```

### end(myId)

Optional cleanup function.

Called when an active quest is terminated.

This can happen when:
- The player switches quests.
- The quest is removed.
- The player leaves.
- The quest completes and automatic termination is enabled.

### noKillWhenDone

By default, setting `waiter.killed = true` terminates the quest.

When `noKillWhenDone` is `true`, automatic termination is disabled.

This is useful when you want the player to manually confirm completion.

Example:

```js
heartbeat: {
    callback: "onPlayerChat",
    noKillWhenDone: true,

    fn(actualId, waiter, myId, message){
        if(actualId !== myId)return

        if(message === "complete"){
            waiter.killed = true
            waiter.questCompletable = true
        }
    }
}
```

> **Important Note:** If you add a player callback like onPlayerChat, it heartbeats on EVERY onPlayerChat, whether it is his or someone else's. The heartbeat is invoked like: `heartbeat(theQuestPlayersId, theWaiter, idOfThePlayerWhoChatted, message)`. So you must compare the questPlayerId to the chattingPlayerId's id.

The player can then use the backpack's End Quest button.

**Note:** `noKillWhenDone` does not automatically complete or remove a quest. The waiter remains registered until the quest is explicitly terminated.

### Lifecycle hooks

The runtime exposes two overridable hooks:

```js
Quest.onQuestUpdated(myId, quest){}
Quest.onQuestKilled(myId, quest){}
```

`onQuestUpdated` runs after a quest has been initialized.

`onQuestKilled` runs when a quest is terminated normally or when its precheck determines it is already completed.

Quest replacements and player-leave cleanup can suppress this hook.

## 9. Quest Registry

The registry stores quest definitions.

### Registering a quest

```js
QuestRegistry.quests["my_quest"] = {
    name: "My Quest",
    description: "An example quest.",
    begin: function*(myId){yield},
    heartbeat: {
        callback: "onPlayerChat",
        fn(){}
    }
}
```

### get(id)

Returns a quest definition or `undefined`.

```js
const q = QuestRegistry.get("my_quest")
```

### assignQuest(myId, id)

Starts a quest directly.

```js
QuestRegistry.assignQuest(myId, "my_quest")
```

**Warning:** Direct assignment does not automatically unlock or select the quest in the backpack.

Use `QuestBackpack.addQuest()` when you want to manage the player's unlocked quest list.

Direct assignment is useful for temporary quests, testing and systems that do not use the backpack.

## 10. Quest Backpack

The backpack manages a player's unlocked quests and current selection.

### addQuest(myId, id)

Unlocks a quest and automatically focuses it.

```js
QuestBackpack.addQuest(myId, "my_quest")
```

The quest must exist in the registry.

If the quest is already unlocked, the operation does nothing.

### rmQuest(myId, id)

Removes an unlocked quest.

```js
QuestBackpack.rmQuest(myId, "my_quest")
```

If the removed quest was currently selected, the backpack selects another unlocked quest if one exists.

### focusQuest(myId)

Refreshes the shop and sidebar and starts the selected quest if it is not already running.

```js
QuestBackpack.focusQuest(myId)
```

It does not restart an already-running instance of the same quest definition.

### onPlayerBoughtShopItem

Handles shop purchases and quest selection.

The backpack automatically recognizes the `Quests` category.

It also handles the special `nkillable|Remove Quest` shop item.

### onPlayerPressedButton

Handles the custom End Quest button.

The button only removes the currently tracked quest if its waiter has `questCompletable === true`.

### tick()

Updates the custom End Quest button according to the currently selected quest.

Call this regularly through Bloxd's `tick` callback.

## 11. Persistence

The backpack automatically saves and loads quest progression using player DB values.

| DB Key | Stored data |
|---|---|
| `crq` | Currently tracked quest ID |
| `crqs` | Unlocked quest IDs, separated by `|` |

### Saving

```js
QuestBackpack.saveDb(myId)
```

### Loading

```js
QuestBackpack.loadDb(myId)
```

Normally, these are handled automatically by `onPlayerJoin` and `onPlayerLeave`.

Unknown or removed quest IDs in saved data are ignored with warnings.

**Important:** Quest IDs must not contain `|`. It is the delimiter used when storing unlocked quests.

The framework saves unlocked quests and the selected quest ID, not the internal generator position or custom waiter properties.

A player therefore starts the selected quest again after reconnecting.

## 12. API Reference

### Quest

| Member | Description |
|---|---|
| `Quest.quest` | Active quest instances indexed by player ID |
| `Quest.callbacks` | Initialized heartbeat dispatchers |
| `Quest.willCallbacks` | Callback names to initialize |
| `Quest.tick()` | Advances active generators |
| `Quest.z_assignWCCbks()` | Initializes callback dispatchers |
| `Quest.z_newQuest(myId, quest)` | Starts a quest |
| `Quest.z_killCurrQ(myId, silent)` | Terminates the active quest |
| `Quest.z_runFenced(fn, ...args)` | Executes a function with error handling |
| `Quest.onQuestUpdated` | Quest update hook |
| `Quest.onQuestKilled` | Quest termination hook |

### QuestRegistry

| Member | Description |
|---|---|
| `QuestRegistry.quests` | Registered quest definitions |
| `QuestRegistry.get(id)` | Gets a quest definition |
| `QuestRegistry.assignQuest(myId, id)` | Assigns a quest directly |

### QuestBackpack

| Member | Description |
|---|---|
| `assignedQuests` | Player progression data |
| `addQuest(myId, id)` | Unlocks and focuses a quest |
| `rmQuest(myId, id)` | Removes an unlocked quest |
| `focusQuest(myId)` | Refreshes and focuses the selected quest |
| `updateShopUi(myId)` | Rebuilds the quest shop |
| `updateSidebar(myId)` | Updates the quest sidebar |
| `saveDb(myId)` | Saves progression |
| `loadDb(myId)` | Loads saved progression |
| `loadWC()` | Connects the backpack completion hook |
| `tick()` | Updates the End Quest button |

## 13. Warnings and Errors

### `[QUESTASSIGNFAIL]`

**Cause:** An unknown quest ID was passed to `assignQuest`, or its heartbeat callback was not initialized.

**Fix:**
- Check that the quest exists in `QuestRegistry.quests`.
- Check that its callback is included in `Quest.willCallbacks`.
- Initialize callbacks before assigning quests.

### `[QUESTLOADWARNING]`

**Cause:** The database contains a quest ID that no longer exists or is not unlocked.

**Fix:** Check whether the quest was renamed, removed or incorrectly saved.

### `[QUESTSWITCHFAIL]`

**Cause:** A player attempted to switch to a quest they have not unlocked.

**Fix:** Unlock the quest through `QuestBackpack.addQuest()` first.

### `[QUESTREMOVEFAIL]`

**Cause:** An attempt was made to remove a quest that is not currently unlocked.

**Fix:** Check the player's unlocked quest set.

### `[FENCED FAIL]`

**Cause:** An exception occurred inside a fenced function.

**Fix:** Inspect the logged exception and the corresponding quest logic.

The framework catches errors to prevent individual quest functions from crashing the surrounding execution flow.

### Common integration mistakes

| Mistake | Result |
|---|---|
| Forgetting `Quest.z_assignWCCbks()` | Heartbeat callback entries are unavailable |
| Forgetting `QuestBackpack.loadWC()` | Backpack does not receive quest termination notifications |
| Not calling the heartbeat dispatcher | Quest heartbeat functions never execute |
| Not calling `Quest.tick()` | Generators never advance |
| Not calling `QuestBackpack.tick()` | End Quest button may not update |
| Using `onDoneKillForced` | Property is ignored |
| Using `QuestRegistry.assignQuest()` expecting an unlock | Quest runs without backpack progression |
| Using `|` in quest IDs | Persistence parsing becomes ambiguous |

## 14. Complete Example

The following example demonstrates registration, generators, heartbeat callbacks, quest unlocking, switching and completion.

```js
import {Quest, QuestRegistry, QuestBackpack} from "./quest-fmwk.js"

QuestRegistry.quests["test_a"] = {
    name: "Test Quest A",
    description: "Complete by saying 'done a'.",

    begin: function*(myId){
        api.sendMessage(myId, "[TEST A] Started!")
        yield
        api.sendMessage(myId, "[TEST A] Generator resumed!")
        yield
        api.sendMessage(myId, "[TEST A] Generator finished!")
    },

    heartbeat: {
        callback: "onPlayerChat",

        fn(actualId, waiter, myId, message){
            if(actualId !== myId)return

            if(message === "done a"){
                api.sendMessage(myId, "[TEST A] Completed!")
                waiter.killed = true
            }
        }
    },

    end(myId){
        api.sendMessage(myId, "[TEST A] Ended!")
    }
}

QuestRegistry.quests["test_b"] = {
    name: "Test Quest B",
    description: "Complete by saying 'done b'.",

    begin: function*(myId){
        api.sendMessage(myId, "[TEST B] Started!")
        yield
        api.sendMessage(myId, "[TEST B] Generator resumed!")
    },

    heartbeat: {
        callback: "onPlayerChat",

        fn(actualId, waiter, myId, message){
            if(actualId !== myId)return

            if(message === "done b"){
                api.sendMessage(myId, "[TEST B] Completed!")
                waiter.killed = true
            }
        }
    },

    end(myId){
        api.sendMessage(myId, "[TEST B] Ended!")
    }
}

QuestRegistry.quests["test_c"] = {
    name: "Test Quest C",
    description: "Say 'point' three times.",

    begin: function*(myId){
        api.sendMessage(myId, "Say 'point' three times!")
        yield
        api.sendMessage(myId, "Halfway there!")
        yield
        api.sendMessage(myId, "Almost done!")
    },

    heartbeat: {
        callback: "onPlayerChat",
        noKillWhenDone: true,

        fn(actualId, waiter, myId, message){
            if(actualId !== myId || message !== "point")return

            waiter.points = (waiter.points ?? 0) + 1

            api.sendMessage(myId, `Points: ${waiter.points}/3`)

            if(waiter.points >= 3){
                api.sendMessage(myId, "Quest completed! Press End Quest.")
                waiter.killed = true
                waiter.questCompletable = true
            }
        }
    },

    end(myId){
        api.sendMessage(myId, "[TEST C] Ended!")
    }
}

// Initialize the framework.
Quest.z_assignWCCbks()
QuestBackpack.loadWC()

function onPlayerChat(myId, message){
    Quest.callbacks.onPlayerChat.fn(myId, message)

    const args = message.split(" ")

    switch(args[0]){
        case "!add":
            QuestBackpack.addQuest(myId, args[1])
            break

        case "!focus":
            if(QuestBackpack.assignedQuests[myId]?.qs.has(args[1])){
                QuestBackpack.assignedQuests[myId].currQuest = args[1]
                QuestBackpack.focusQuest(myId)
            }
            break

        case "!quests":
            api.sendMessage(myId, JSON.stringify({
                unlocked: [...QuestBackpack.assignedQuests[myId].qs],
                current: QuestBackpack.assignedQuests[myId].currQuest,
                running: Quest.quest[myId]?.q.name ?? "None"
            }))
            break
    }
}

onPlayerJoin = QuestBackpack.onPlayerJoin.bind(QuestBackpack)
onPlayerLeave = QuestBackpack.onPlayerLeave.bind(QuestBackpack)

onPlayerBoughtShopItem = QuestBackpack.onPlayerBoughtShopItem.bind(QuestBackpack)
onPlayerPressedButton = QuestBackpack.onPlayerPressedButton.bind(QuestBackpack)

tick = () => {
    Quest.tick()
    QuestBackpack.tick()
}
```

### Testing commands

| Command | Function |
|---|---|
| `!add test_a` | Unlock and focus Test A |
| `!add test_b` | Unlock and focus Test B |
| `!add test_c` | Unlock and focus Test C |
| `!focus test_a` | Switch to Test A if unlocked |
| `!quests` | Inspect unlocked, selected and running quests |

---
## 15. A Cinematic Example
```js

import { Quest, QuestRegistry, QuestBackpack } from "./quest-fmwk.js";

// Register the pickup callback BEFORE initializing callback dispatchers.
if(!Quest.willCallbacks.includes("onPlayerPickedUpItem")){
Quest.willCallbacks.push("onPlayerPickedUpItem");
}

Quest.z_assignWCCbks();
QuestBackpack.loadWC();

// The cinematic quest.
QuestRegistry.quests.dirt_intro={
name:"The First Block",
description:"A strange discovery. Collect one Dirt.",
icon:"Dirt",

*begin(myId){
const [x,y,z]=api.getPosition(myId);
const transition={outMs:500,holdMs:250,inMs:600};

// Cinematic camera sequence.
api.setClientOption(myId,"gameCamera",{
mode:"path",
keyframes:[
{timeMs:0,position:[x+9,y+7,z+9],lookAt:[x,y+1,z]},
{timeMs:2200,position:[x+5,y+5,z-8],lookAt:[x,y+1,z]},
{timeMs:4400,position:[x-8,y+6,z-5],lookAt:[x,y+1,z]},
{timeMs:6500,position:[x,y+3,z+5],lookAt:[x,y+1,z]}
],
transition,
letterbox:true,
hideHud:true
});

// Wait approximately 7 seconds at 20 ticks per second.
for(let i=0;i<140;i++)yield;

// Restore normal camera.
api.setClientOption(myId,"gameCamera",{
mode:"default",
transition
});

// Opening dialogue.
api.setClientOption(myId,"dialogue",{
speakerName:"???",
line:"Welcome, traveler.",
voice:"soft"
});

for(let i=0;i<45;i++)yield;

api.setClientOption(myId,"dialogue",{
speakerName:"???",
line:"Every great journey starts somewhere.",
voice:"regular"
});

for(let i=0;i<55;i++)yield;

api.setClientOption(myId,"dialogue",{
speakerName:"???",
line:"Find a block of Dirt. Bring it to me.",
voice:"lively"
});

for(let i=0;i<55;i++)yield;

api.setClientOption(myId,"dialogue",null);

// Keep the quest alive until it is completed or cancelled.
while(true)yield;
},

heartbeat:{
callback:"onPlayerPickedUpItem",
noKillWhenDone:true,
fn(myId,waiter,actualId,itemName,itemAmount,itemEntityId){
if(actualId!==myId)return
if(itemName!=="Dirt"||itemAmount<1)return;

waiter.questCompletable=true;
waiter.killed=true;

api.setClientOption(myId,"dialogue",{
speakerName:"???",
line:"You found it! Your journey has begun.",
voice:"lively"
});

api.playSound(myId,"success",1,1);
}
},

end(myId){
api.setClientOption(myId,"gameCamera",{
mode:"default",
blendInMs:500
});
api.setClientOption(myId,"dialogue",null);
}
};


// Forward the pickup event into the framework.
onPlayerPickedUpItem=(myId,itemName,itemAmount,itemEntityId)=>{
Quest.callbacks.onPlayerPickedUpItem.fn(
myId,
itemName,
itemAmount,
itemEntityId
);
};

onPlayerJoin =(myId)=>{ QuestBackpack.onPlayerJoin.bind(QuestBackpack)(myId);QuestBackpack.addQuest(myId,"dirt_intro");}
onPlayerLeave = QuestBackpack.onPlayerLeave.bind(QuestBackpack)

onPlayerBoughtShopItem = QuestBackpack.onPlayerBoughtShopItem.bind(QuestBackpack)
onPlayerPressedButton = QuestBackpack.onPlayerPressedButton.bind(QuestBackpack)

tick = () => {
    Quest.tick()
    QuestBackpack.tick()
}
```
---
## Final Notes

Quest Framework is intended to be extended.

You can build additional systems on top of it, including:
- Quest chains and prerequisites.
- Multi-stage objectives.
- Quest rewards.
- Timed quests.
- NPC dialogue integration.
- Achievement systems.
- Custom quest interfaces.

The runtime handles the execution infrastructure. Your quest definitions handle the actual gameplay.

**Happy quest building!**
