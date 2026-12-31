"""Cuts the blank tee out of its photo. Usage: python3 scripts/cut-tee.py photo-2800px.jpg out-dir"""
import sys
import cv2
import numpy as np

photo, out = sys.argv[1:]
image = cv2.imread(photo)[150:1750, 560:2260]
# Traced by hand on a contrast-stretched copy, because the tee and the wall are both near white.
outline = [
    (645, 96), (662, 91), (679, 85), (690, 94), (740, 104), (800, 111), (860, 111), (920, 103), (953, 92),
    (968, 83), (980, 90), (1003, 97), (1030, 110), (1100, 138), (1160, 158), (1200, 172), (1237, 188),
    (1300, 239), (1400, 327), (1474, 385), (1500, 408), (1560, 459), (1500, 539), (1401, 672), (1370, 658),
    (1332, 632), (1311, 592), (1300, 582), (1274, 570), (1268, 604), (1267, 700), (1265, 900), (1267, 1100),
    (1260, 1250), (1263, 1400), (1266, 1480), (1190, 1476), (1060, 1476), (800, 1473), (540, 1476),
    (410, 1477), (399, 1472), (403, 1400), (405, 1200), (406, 1000), (407, 880), (404, 700), (403, 562),
    (372, 607), (322, 660), (285, 694), (279, 689), (241, 647), (182, 583), (84, 501), (102, 480),
    (202, 390), (302, 299), (402, 204), (432, 190), (500, 161), (600, 121),
]
big = np.zeros((image.shape[0] * 4, image.shape[1] * 4), np.uint8)
cv2.fillPoly(big, [np.array(outline) * 4], 255)
alpha = cv2.resize(big, image.shape[1::-1], interpolation=cv2.INTER_AREA)
# Rounds the corners between the traced points, then keeps the edge soft by about one pixel.
alpha = cv2.GaussianBlur(alpha, (0, 0), 4).astype(np.float32)
alpha = np.clip((alpha - 127.5) * 0.09 + 0.5, 0, 1)

grey = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY).astype(np.float32)
cloth = np.median(grey[alpha > 0.99])
# More contrast than the photo has, so the folds show through the drawing.
cloth = np.clip(236 + (grey - cloth) * 1.9, 60, 255)
rgba = np.dstack([cloth, cloth, cloth, alpha * 255]).round().astype(np.uint8)
x0, y0, x1, y1 = 66, 66, 1578, 1494  # 1512 x 1428, scaled to 1200 wide
rgba = cv2.resize(rgba[y0:y1, x0:x1], (1200, 1133), interpolation=cv2.INTER_AREA)
cv2.imwrite(f"{out}/tee.png", rgba)
