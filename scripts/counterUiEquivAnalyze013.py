#!/usr/bin/env python3
"""CMD-20261225-013 P0 — A 단독(Beta 6.3.6) 릴리스 빌드 동일 tick 스크린숏 비교.

기준선: CMD-012에서 캡처한 ef05f05 빌드(dist-baseline) 결과 docs/data/counter-ui-cmd012/equiv/baseline
후보  : CMD-013 릴리스 빌드(9cdbb98+3f0b5f9, dist) 결과 docs/data/beta-636/release/equiv/a

사용:
  python3 scripts/counterUiEquivAnalyze013.py \
    --base /workspace/BBS_counter_ui_cmd012/docs/data/counter-ui-cmd012/equiv/baseline \
    --cand docs/data/beta-636/release/equiv/a \
    --out docs/data/beta-636/release/equiv/compare.json
"""
import argparse
import json
import os
import numpy as np
from PIL import Image

LABEL_BOX = (200, 412, 282, 444)   # '반격 타이밍' / '지금이다!' (중앙 240, 기준선 432, 그림자 여유 포함)
TIME_BOX = (366, 430, 416, 468)    # 남은 시간 'x.xs' (좌측 380, 기준선 453, 그림자 여유 포함)


def load(path):
    return np.asarray(Image.open(path).convert('RGBA')).astype(np.float32)


def premult_max_diff(a, b):
    pa = a[..., :3] * (a[..., 3:4] / 255.0)
    pb = b[..., :3] * (b[..., 3:4] / 255.0)
    return np.maximum(np.abs(pa - pb).max(axis=2), np.abs(a[..., 3] - b[..., 3]))


def box_mask(box):
    m = np.zeros((480, 480), dtype=bool)
    x0, y0, x1, y1 = box
    m[y0:y1, x0:x1] = True
    return m


LM, TM = box_mask(LABEL_BOX), box_mask(TIME_BOX)


def diff_stats(d, mask=None):
    if mask is not None:
        d = np.where(mask, d, 0)
    any_ = d > 0
    if not any_.any():
        return {'diffPixels': 0, 'maxChannelDelta': 0.0, 'gt2': 0, 'gt8': 0, 'gt16': 0}
    ys, xs = np.nonzero(any_)
    return {
        'diffPixels': int(any_.sum()),
        'maxChannelDelta': float(round(float(d.max()), 1)),
        'gt2': int((d > 2).sum()), 'gt8': int((d > 8).sum()), 'gt16': int((d > 16).sum()),
        'bbox': [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())],
        'meanAbsPerChanged': round(float(d[any_].mean()), 2),
    }


def digest_of(run):
    return (run or {}).get('digest') or (run or {}).get('digest2')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', required=True)
    ap.add_argument('--cand', required=True)
    ap.add_argument('--out', required=True)
    args = ap.parse_args()

    base = json.load(open(os.path.join(args.base, 'result.json')))
    cand = json.load(open(os.path.join(args.cand, 'result.json')))

    digest_rows = []
    for run_key, brun in base['runs'].items():
        crun = cand['runs'].get(run_key, {})
        bd, cd = digest_of(brun), digest_of(crun)
        digest_rows.append({'run': run_key, 'base': bd, 'cand': cd,
                            'equal': bool(bd and cd and bd.get('sha256') == cd.get('sha256') and bd.get('ticks') == cd.get('ticks'))})

    rows = []
    worst = {'maxChannelDelta': 0}
    for run_key, brun in base['runs'].items():
        crun = cand['runs'].get(run_key, {})
        bcaps = {c['name']: c for c in brun.get('caps', [])}
        ccaps = {c['name']: c for c in crun.get('caps', [])}
        for name, bc in bcaps.items():
            cc = ccaps.get(name)
            if cc is None:
                rows.append({'run': run_key, 'name': name, 'error': 'missing candidate capture'})
                continue
            if not bc.get('file') or not cc.get('file'):
                rows.append({'run': run_key, 'name': name, 'note': 'png pruned'})
                continue
            fb = os.path.join(args.base, bc['file'])
            fc = os.path.join(args.cand, cc['file'])
            a, b = load(fb), load(fc)
            d = premult_max_diff(a, b)
            total = diff_stats(d)
            in_label = diff_stats(d, LM & ~TM)
            in_time = diff_stats(d, TM)
            outside = diff_stats(d, ~(LM | TM))
            rows.append({'run': run_key, 'name': name, 'baselineFile': bc['file'], 'candidateFile': cc['file'],
                         'total': total, 'inLabelBox': in_label, 'inTimeBox': in_time, 'outsideTextBoxes': outside,
                         'stateEqual': bc['state'] == cc['state']})
            if total['maxChannelDelta'] > worst['maxChannelDelta']:
                worst = {'maxChannelDelta': total['maxChannelDelta'], 'run': run_key, 'name': name, 'total': total, 'outside': outside}

    all_outside = sum(r['outsideTextBoxes']['diffPixels'] for r in rows if 'total' in r)
    all_gt8 = sum(r['total']['gt8'] for r in rows if 'total' in r)
    all_gt16 = sum(r['total']['gt16'] for r in rows if 'total' in r)
    changed = [r for r in rows if 'total' in r and r['total']['diffPixels'] > 0]
    state_diff = [r['run'] + '/' + r['name'] for r in rows if 'stateEqual' in r and not r['stateEqual']]
    summary = {
        'runs': len(digest_rows),
        'digestEqual': sum(1 for x in digest_rows if x['equal']),
        'digestMismatch': [x['run'] for x in digest_rows if not x['equal']],
        'pairs': len([r for r in rows if 'total' in r]),
        'pairsWithDiff': len(changed),
        'outsideLabelBoxPixels': int(sum(r['outsideTextBoxes']['diffPixels'] for r in rows if 'total' in r)),
        'outsideLabelOnlyPixels': int(sum(r['inTimeBox']['diffPixels'] for r in rows if 'total' in r)),
        'gt8Total': int(all_gt8), 'gt16Total': int(all_gt16),
        'stateMismatch': state_diff,
        'maxChannelDelta': max((r['total']['maxChannelDelta'] for r in rows if 'total' in r), default=0),
        'diffPixelMedianPerChangedPair': float(np.median([r['total']['diffPixels'] for r in changed])) if changed else 0,
        'diffPixelMax': max((r['total']['diffPixels'] for r in rows if 'total' in r), default=0),
        'lt8Only': all(r['total']['gt8'] == 0 for r in rows if 'total' in r),
        'errors': {'base': base.get('errors'), 'cand': cand.get('errors')},
    }
    out = {
        'generatedAt': __import__('datetime').datetime.now().isoformat(timespec='seconds'),
        'base': args.base, 'cand': args.cand,
        'boxes': {'label': LABEL_BOX, 'time': TIME_BOX},
        'note': 'premultiplied 최대 채널 차이 · 동일 tick 캡처 쌍. 후보 A는 라벨 텍스트 영역(200..282, 412..444) 안에서만 차이가 나야 한다.',
        'summary': summary, 'digests': digest_rows, 'worst': worst, 'rows': rows,
    }
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    json.dump(out, open(args.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(json.dumps(summary, ensure_ascii=False))
    print('worst', json.dumps(worst, ensure_ascii=False)[:300])


if __name__ == '__main__':
    main()
