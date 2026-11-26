# Great Wide Naija

Explore Nigeria on foot, by road, and from the air.

## Run locally

In PowerShell, run these commands from the project root.

```powershell
npm.cmd ci
npm.cmd run serve
```

Open [the game](http://127.0.0.1:8801) and leave the terminal open while playing. On an existing checkout with dependencies installed, go straight to `npm.cmd run serve`.


| Key | Action |
| --- | --- |
| W, A, S, D | Move or drive |
| Mouse | Look |
| E | Interact, enter or exit a vehicle |
| V | Toggle first person and chase view |
| F | Toggle powered flight |
| C | Open the wardrobe on the ground. Drag the view to spin |
| Space / Ctrl | Climb / descend in powered flight |
| Shift | Boost in powered flight |
| M | Open the map and choose a Sky-Drop |
| Q / Space | Deploy the wingsuit / parachute during Sky-Drop |

Run `npm.cmd run verify` for the browser smoke test, performance and camera checks, and canonical screenshot comparison.
