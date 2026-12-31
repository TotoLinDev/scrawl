"""Bends the cut-out tee into a fitted, shorter one. Usage: python3 scripts/fit-tee.py tee.png fitted.png"""
import sys
import cv2
import numpy as np

source, out = sys.argv[1:]
tee = cv2.imread(source, cv2.IMREAD_UNCHANGED).astype(np.float32)
height, width = tee.shape[:2]
tee[..., :3] *= tee[..., 3:] / 255  # So the empty part around the tee does not bleed into its edge.

MIDDLE, HALF_BODY = 609, 343
ARMPIT, HEM = 400, 1119
NEW_HEM = 890
SLEEVE = 0.55  # How much of the sleeve's reach stays.
GROW = 1.2

v, u = np.mgrid[0:height, 0:width].astype(np.float32)
# The finished tee is a little larger again, and sits in the middle.
v = (v - height / 2) / GROW + (20 + NEW_HEM) / 2
u = (u - width / 2) / GROW + MIDDLE

# Shorter: the cloth below the arms closes up, more and more towards the hem.
below = np.clip(v - ARMPIT, 0, None)
room = NEW_HEM - ARMPIT
y = v + (HEM - NEW_HEM) * (below / room) ** 1.5

# Narrower: how much of its width the body keeps at this height.
keeps = np.interp(v[:, 0], [0, 200, ARMPIT, 620, 740, NEW_HEM], [0.95, 0.93, 0.87, 0.775, 0.79, 0.85])
keeps = cv2.GaussianBlur(keeps.reshape(-1, 1).astype(np.float32), (1, 0 or 151), 45)
away = (u - MIDDLE) / keeps
outside = np.clip(np.abs(away) - HALF_BODY * 0.97, 0, None)
x = MIDDLE + np.sign(away) * (np.abs(away) + outside * (1 / SLEEVE - 1) * np.clip((560 - v) / 120, 0, 1))
# Sleeves end higher.
y += np.clip(np.abs(x - MIDDLE) - HALF_BODY, 0, None) * 0.16

fitted = cv2.remap(tee, x.astype(np.float32), y.astype(np.float32), cv2.INTER_CUBIC, borderValue=(0, 0, 0, 0))
fitted[..., :3] /= np.maximum(fitted[..., 3:], 1) / 255
cv2.imwrite(out, np.clip(fitted, 0, 255).round().astype(np.uint8))
