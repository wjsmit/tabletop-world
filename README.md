# Tabletop World

Two games for Meta Quest, played on your real table:
- **Tabletop World** (this page): a living village to build and defend.
- **Tabletop Tactics** (`rts/`): a real-time battle between regiments, at https://wjsmit.github.io/tabletop-world/rts/

A living miniature world for Meta Quest, played on your real table or bed.
Open https://wjsmit.github.io/tabletop-world/ in the headset's browser.

## Playing
- **Choose a surface:** point at a highlighted table or bed and pull the trigger (or pinch).
  If none is highlighted, touch three points: near-left corner, near-right corner, far edge.
- **Build:** pick something on the panel, then point at the board. Drag to paint rivers and fences.
- **Grab** a person, animal or monster with the grip button (or the Grab tool and a pinch).
- **Turning:** tap a piece again with the same tool, use the Turn tool, or flick the right stick while pointing at it. Walls and fences line up by themselves, and you can drag to draw them.
- **Right stick up/down** adjusts board height.
- **Monsters** tab: place them one at a time, or switch on Raids. Raids are off to begin with.

## Battle
On the **Battle** tab, press **Start battle**: ten nights of monsters attack your castle.
- **Grab** a monster and flick it away: hard landings and water hurt, and off the table is the end of it.
- **Boulder:** pinch, swing and let go to throw. A quick pinch lobs one at whatever you point at.
- Monsters throw rocks and spit fire at **you**. Dodge, or swat them away with your hand. Too many hits knock you out for a few seconds. Switch this off on the Battle tab.
- Monsters smash trees, fences, farms and houses. Houses become rubble that villagers rebuild later.
- Boulders, lightning, rain and healing use magic, which refills. Walls, towers and guards help.

**World → Shrink me** puts you inside the village. Left stick walks, right stick turns.

## The village
Woodcutters fell trees and carry logs to the woodshop. Builders take planks to house and tower sites.
Farmers harvest wheat, guards and knights fight monsters, trees grow back and people sleep at night.

## Credits
Scenery and textures are generated in code (`js/models.js`, `js/textures.js`).
Animated people and creatures, and sounds, are CC0: see `assets/NOTICE.txt`. Built with three.js.

## Tabletop Tactics
Command regiments of spearmen, knights and archers against goblins, orc brutes, skeleton archers, a troll and a dragon.
Hold more of the three bridge flags than the enemy to drain their army; losing regiments drains yours.
- **Select:** tap a regiment, or drag a box across the table. Grip clears the selection.
- **Order:** tap the ground to move (they form up), tap an enemy to attack.
- **Counters:** spearmen stop knights, trolls and charges; knights ride down archers; archers beat slow infantry and are the answer to the dragon. Forests slow units and stop half the arrows.
- **Flanks:** a regiment hit from the side takes 35% more damage, from behind 70% more (goblins are worse still). Pin with one regiment, strike with another.
- **Hills:** archers shooting downhill reach further and hit harder; melee fighting uphill is weaker. Lighter grass marks the high ground.
- **No luck:** combat has no dice. The same orders always give the same result, so the better commander wins.
- **Charge** (knights) and **Volley** (archers) recover over time. **Zoom** brings you down to the battle line.

### How it was balanced
`rts/js/rts.js` holds the rules with no graphics. Equal-budget armies of every pair of unit types were simulated to tune the counters,
then five strategies for the enemy general played every strategy for the player side over hundreds of simulated battles.
The enemy draws its strategy from the Nash equilibrium of that tournament, so no single approach beats it reliably,
and it rethinks every two minutes. Easy uses its two weakest strategies on purpose; Hard makes it sharper and stronger.

Skill was tested with three simulated commanders: a novice (herds everyone to the nearest flag), an average one (no kiting, focus fire, flanking or terrain)
and an expert (all of these). With equal skill on both sides the game is even (expert against expert: 50%). The expert beats the novice in every test battle
and the average commander in nearly all, and the same battle replayed gives the same result.
