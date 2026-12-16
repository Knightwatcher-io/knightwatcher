"""The realm: the knight's purse, renown and the rules that fill them.

earn.py holds the earning rules, pure: no file, no clock, no logging. tools/realm-sim.py runs them
over invented households to tune the numbers they hold. bestiary.py, pure as well, keeps which
creatures the household has met and the trophies of its milestones.

file.py reads, checks, mends and writes the realm file, realm.json, and reads the admin page's
restore and reset from realm-admin.json. catalogue.py reads the prices from the packs, and
place.py finds where the knight puts what it buys, with the page's own fit. shop.py holds the
keeper the collector's loop runs at each poll: it earns, answers the orders from the walls
(collector/orders.py), lets the knight shop, applies the admin page's actions and writes the file.
"""
