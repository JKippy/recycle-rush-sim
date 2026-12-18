# Recycle Rush Sim

A playable 3D browser and phone simulator for the 2015 FRC game **Recycle Rush**.

## Play

```bash
npm install
npm run dev
```

Open the local URL, pick one of the six 2015 robots, then start a full match or free practice.

## Modes

- **Full match:** 3-2-1 countdown, 15 s auto, 2:15 teleop, then a score breakdown.
- **Free practice:** no timer. Press `R` to reset the field.

## Desktop controls

| Action | Keys |
| --- | --- |
| Drive / strafe | WASD or arrows |
| Turn | Q / E |
| Intake | Space |
| Stack / deposit | F or Up |
| Container grab / cap | C |
| Litter | L |
| Can-burglar | B |
| Human player feed | H |
| Camera | V |
| Reset practice | R |
| Pause | Esc or P |

Gamepad: left stick drive, right stick turn, A intake, B can, X litter, Y burglar, RB stack, LB HP feed.

## Phone controls

Left stick drives from the camera view, right stick turns, and the action buttons cover intake, score/drop, can, litter, burglar, and HP feed. Camera sits by the HUD. Buttons light up when an action is in range. Portrait play works; landscape shows more of the field.

## Scoring

Official 2015 values: auto sets, 2 points per scored gray tote, 4 × container level, 6 for litter in a scored container, 1 for landfill litter, 4 for unprocessed litter, and 20 / 40 coopertition.
