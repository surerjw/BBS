#!/usr/bin/env python3
"""CMD-20261225-006 — 동일 tick 캡처 비교(픽셀 diff·게임 상태 diff·Canvas 콜 diff).

사용:
  python3 scripts/compareChronoCacheEquiv.py --base docs/data/chrono-cache-cmd006/equiv/baseline \
      --cand docs/data/chrono-cache-cmd006/equiv/composite --out docs/data/chrono-cache-cmd006/compare-composite.json \
      [--diff-dir docs/data/chrono-cache-cmd006/diff-composite] [--zoom KEY]
"""
import argparse, json, os, hashlib
from collections import defaultdict
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('--base', required=True)
ap.add_argument('--cand', required=True)
ap.add_argument('--out', required=True)
ap.add_argument('--diff-dir', default=None)
ap.add_argument('--max-diff-images', type=int, default=8)
ap.add_argument('--zoom', action='append', default=[])
args = ap.parse_args()

base = json.load(open(os.path.join(args.base, 'result.json')))
cand = json.load(open(os.path.join(args.cand, 'result.json')))

def key(c): return (c['scenario'], c['tickWanted'])

bmap = {key(c): c for c in base['captures']}
cmap = {key(c): c for c in cand['captures']}
missing = sorted(set(bmap) - set(cmap))
extra = sorted(set(cmap) - set(bmap))

def deep_diff(a, b, path=''):
    out = []
    if type(a) != type(b):
        return [f'{path}: type {type(a).__name__} != {type(b).__name__}']
    if isinstance(a, dict):
        for k in sorted(set(a) | set(b)):
            if k not in a: out.append(f'{path}.{k}: missing in base')
            elif k not in b: out.append(f'{path}.{k}: missing in cand')
            else: out += deep_diff(a[k], b[k], f'{path}.{k}')
    elif isinstance(a, list):
        if len(a) != len(b): out.append(f'{path}: len {len(a)} != {len(b)}')
        for i, (x, y) in enumerate(zip(a, b)):
            out += deep_diff(x, y, f'{path}[{i}]')
            if len(out) > 20: break
    elif a != b:
        out.append(f'{path}: {a!r} != {b!r}')
    return out

res = {
    'base': args.base, 'cand': args.cand,
    'capturesBase': len(bmap), 'capturesCand': len(cmap), 'missing': missing, 'extra': extra,
    'pixel': {'identical': 0, 'different': 0, 'total': 0},
    'state': {'identical': 0, 'different': 0, 'diffs': []},
    'calls': {}, 'digest': {},
}
# state digests per scenario
for sid, sv in base['scenarios'].items():
    cv = cand['scenarios'].get(sid)
    res['digest'][sid] = {
        'base': sv.get('digest', {}).get('sha256'),
        'cand': cv.get('digest', {}).get('sha256') if cv else None,
        'equal': bool(cv and sv.get('digest', {}).get('sha256') == cv.get('digest', {}).get('sha256')),
        'ticksBase': sv.get('digest', {}).get('ticks'), 'ticksCand': cv.get('digest', {}).get('ticks') if cv else None,
        'canvasCreateBase': sv.get('shell', {}).get('canvasCreate'), 'canvasCreateCand': cv.get('shell', {}).get('canvasCreate') if cv else None,
    }

diff_rows = []
if args.diff_dir:
    os.makedirs(args.diff_dir, exist_ok=True)

for k in sorted(set(bmap) & set(cmap)):
    bc, cc = bmap[k], cmap[k]
    res['pixel']['total'] += 1
    same_sha = bc['pngSha256'] == cc['pngSha256']
    if same_sha:
        res['pixel']['identical'] += 1
    else:
        res['pixel']['different'] += 1
        pa = os.path.join(os.path.dirname(args.base), '..', os.path.basename(bc['file']))
        # 파일 경로는 docs/.../equiv/<label>/<name> 상대 경로 기준
        fa = os.path.join(args.base, os.path.basename(bc['file']))
        fb = os.path.join(args.cand, os.path.basename(cc['file']))
        A = np.asarray(Image.open(fa).convert('RGBA'), dtype=np.int16)
        B = np.asarray(Image.open(fb).convert('RGBA'), dtype=np.int16)
        d = np.abs(A - B)
        dm = d.max(axis=2)
        ys, xs = np.where(dm > 0)
        pix = int(len(xs))
        row = {
            'scenario': k[0], 'tickWanted': k[1], 'shaBase': bc['pngSha256'], 'shaCand': cc['pngSha256'],
            'diffPixels': pix, 'totalPixels': 480 * 480, 'diffRatio': round(pix / (480 * 480), 8),
            'maxChannelDelta': int(dm.max()) if pix else 0,
            'bbox': [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())] if pix else None,
            'deltaHistogram': {str(int(v)): int((dm == v).sum()) for v in np.unique(dm) if v > 0},
            'positions': [[int(x), int(y), int(A[y, x, 0]), int(A[y, x, 1]), int(A[y, x, 2]), int(A[y, x, 3]), int(B[y, x, 0]), int(B[y, x, 1]), int(B[y, x, 2]), int(B[y, x, 3])] for y, x in list(zip(ys, xs))[:12]],
        }
        diff_rows.append(row)
        if args.diff_dir and len(diff_rows) <= args.max_diff_images:
            amp = np.clip(dm * 60, 0, 255).astype(np.uint8)
            rgb = np.zeros((480, 480, 3), dtype=np.uint8)
            rgb[..., 0] = amp
            Image.fromarray(rgb).save(os.path.join(args.diff_dir, f'{k[0]}-t{k[1]:04d}-diffx60.png'))
    # state compare
    sd = deep_diff(bc.get('state'), cc.get('state'))
    if sd:
        res['state']['different'] += 1
        if len(res['state']['diffs']) < 12:
            res['state']['diffs'].append({'scenario': k[0], 'tick': k[1], 'diffs': sd[:10]})
    else:
        res['state']['identical'] += 1

# calls: steady (tick > 1) per scenario
by_sc = defaultdict(lambda: {'base': [], 'cand': [], 'coldBase': [], 'coldCand': [], 'baseOps': {}, 'candOps': {}})
for k, bc in bmap.items():
    cc = cmap.get(k)
    if not cc: continue
    scen = k[0]
    if scen == 'gearknight-check':
        pass
    if k[1] > 1:
        by_sc[scen]['base'].append(bc['frameCalls']); by_sc[scen]['cand'].append(cc['frameCalls'])
        for op, v in (bc.get('frameOps') or {}).items(): by_sc[scen]['baseOps'][op] = by_sc[scen]['baseOps'].get(op, 0) + v
        for op, v in (cc.get('frameOps') or {}).items(): by_sc[scen]['candOps'][op] = by_sc[scen]['candOps'].get(op, 0) + v
    else:
        by_sc[scen]['coldBase'].append(bc['frameCalls']); by_sc[scen]['coldCand'].append(cc['frameCalls'])
for scen, v in by_sc.items():
    if not v['base']: continue
    b_avg = sum(v['base']) / len(v['base']); c_avg = sum(v['cand']) / len(v['cand'])
    res['calls'][scen] = {
        'steadyFrames': len(v['base']), 'baseAvg': round(b_avg, 2), 'candAvg': round(c_avg, 2),
        'delta': round(c_avg - b_avg, 2), 'pct': round((c_avg - b_avg) / b_avg * 100, 2) if b_avg else None,
        'coldBase': v['coldBase'], 'coldCand': v['coldCand'],
        'baseOps': v['baseOps'], 'candOps': v['candOps'],
    }

res['pixel']['diffDetails'] = sorted(diff_rows, key=lambda r: (-r['diffPixels'], r['scenario']))[:40]
res['pixel']['diffScenarios'] = sorted(set(r['scenario'] for r in diff_rows))

os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
json.dump(res, open(args.out, 'w'), ensure_ascii=False, indent=2)

print(f"== {args.cand}")
print(f"captures {res['pixel']['total']} (missing {len(missing)}, extra {len(extra)})")
print(f"pixel identical {res['pixel']['identical']} / different {res['pixel']['different']} · diff scenarios {len(res['pixel']['diffScenarios'])}")
for r in res['pixel']['diffDetails'][:8]:
    print(f"  DIFF {r['scenario']} t{r['tickWanted']}: px={r['diffPixels']} ({r['diffRatio']*100:.4f}%) maxΔ={r['maxChannelDelta']} bbox={r['bbox']} hist={r['deltaHistogram']}")
print(f"state identical {res['state']['identical']} / different {res['state']['different']}")
for d in res['state']['diffs'][:4]:
    print('  STATE DIFF', d['scenario'], d['tick'], d['diffs'][:3])
bad_digest = [s for s, v in res['digest'].items() if not v['equal']]
print(f"tick-state digest equal {len(res['digest'])-len(bad_digest)}/{len(res['digest'])} · mismatch {bad_digest}")
for scen, c in res['calls'].items():
    if c['steadyFrames'] and scen not in ('normal-쉬움','normal-보통','normal-어려움'):
        print(f"  calls {scen}: steady {c['baseAvg']} -> {c['candAvg']} (Δ {c['delta']}, {c['pct']}%) · cold t1 {c['coldBase']} -> {c['coldCand']}")
