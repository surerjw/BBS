#!/usr/bin/env python3
"""CMD-20261225-014 P3 — 시각 안정성 종합 분석 (180프레임 합성 회전 · 180tick 게임 시퀀스).

- 기준선: Beta 6.3.4 (85a062b, 벡터 기어 렌더) · 현재: Beta 6.3.6 (46face7, 2× 스프라이트 래스터 캐시)
- 전이 정의(CMD-011/012와 동일): 연속 두 프레임 같은 픽셀의 WCAG 상대 휘도가 10% 이상 변하고 어두운 쪽 < 0.80
- 이동 도형 경계 통과(motion-explained): ±4px 공간 변위로 잔차 ≤35% 설명
- 고정 위치 휘도 변화(in-place): 그 외(같은 자리 휘도 변화)
- 추가(CMD-014): 픽셀별 변화량·반복 주기(FFT/부호 반전)·동시 변화 영역(연결 요소)·
  게임 상태(무적 점멸·반격 창·폭주·피격 플래시) 동시 발생 여부.
자동 픽셀 계측이며 사람의 시각·광과민 안전 보증이 아니다.
"""
import argparse
import gc
import json
import math
import os
import numpy as np
from PIL import Image

W = H = 480
SHIFT = 4
RESIDUAL_RATIO = 0.35
EPS = 0.002


def load_rgba(path):
    return np.asarray(Image.open(path).convert('RGBA')).astype(np.float32)


def load_lum(path):
    rgba = load_rgba(path)
    return 0.2126 * rgba[..., 0] + 0.7152 * rgba[..., 1] + 0.0722 * rgba[..., 2]


def lin_from_lum(L):
    c = L / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def transition_mask(Y):
    y0, y1 = Y[:-1], Y[1:]
    lo = np.minimum(y0, y1)
    hi = np.maximum(y0, y1)
    return ((hi - lo) / np.maximum(hi, 1e-6) >= 0.10) & (lo < 0.80)


def classify(Y, shift=SHIFT, ratio=RESIDUAL_RATIO):
    T = Y.shape[0]
    trans = transition_mask(Y)
    inplace = np.zeros((T - 1, H, W), dtype=bool)
    motion = np.zeros((T - 1, H, W), dtype=bool)
    for t in range(T - 1):
        ys, xs = np.nonzero(trans[t])
        if ys.size == 0:
            continue
        yt = Y[t]
        yt1 = Y[t + 1]
        cur = yt1[ys, xs]
        prev = yt[ys, xs]
        thresh = ratio * np.abs(cur - prev) + EPS
        explained = np.zeros(ys.size, dtype=bool)
        for oy in range(-shift, shift + 1):
            for ox in range(-shift, shift + 1):
                if oy == 0 and ox == 0:
                    continue
                ny = ys + oy
                nx = xs + ox
                ok = (ny >= 0) & (ny < H) & (nx >= 0) & (nx < W)
                if not ok.any():
                    continue
                res = np.abs(yt[ny[ok], nx[ok]] - cur[ok])
                local = np.zeros(ys.size, dtype=bool)
                local[ok] = res <= thresh[ok]
                explained |= local
        motion[t, ys[explained], xs[explained]] = True
        inplace[t, ys[~explained], xs[~explained]] = True
    return trans, motion, inplace


def reversal_counts(events, L):
    T = events.shape[0] + 1
    dl = np.diff(L, axis=0)
    sign = np.sign(np.where(np.abs(dl) < 2.0, 0, dl)).astype(np.int8)
    ev = events.reshape(T - 1, -1)
    sg = sign.reshape(T - 1, -1)
    m = ev.any(axis=0)
    sg = sg[:, m]
    last = np.zeros(sg.shape[1], dtype=np.int8)
    rev = np.zeros(sg.shape[1], dtype=np.int16)
    for t in range(sg.shape[0]):
        cur = sg[t]
        nz = cur != 0
        ch = nz & (last != 0) & (cur != last)
        rev += ch
        last = np.where(nz, cur, last)
    out = np.zeros(ev.shape[1], dtype=np.int16)
    out[m] = rev
    return out.reshape(H, W)


def summarize(trans, motion, inplace, mask):
    tp = trans.sum(axis=0)
    mp = motion.sum(axis=0)
    ip = inplace.sum(axis=0)
    return {
        'pixels': int(mask.sum()),
        'transitionsAll': {'ge4': int((tp >= 4)[mask].sum()), 'ge8': int((tp >= 8)[mask].sum()), 'ge12': int((tp >= 12)[mask].sum())},
        'motionExplained': {'ge4': int((mp >= 4)[mask].sum()), 'ge8': int((mp >= 8)[mask].sum()), 'ge12': int((mp >= 12)[mask].sum())},
        'inPlaceFixedLocation': {
            'ge4': int((ip >= 4)[mask].sum()), 'ge8': int((ip >= 8)[mask].sum()), 'ge12': int((ip >= 12)[mask].sum()),
            'maxPerPixel': int(ip[mask].max()) if mask.any() else 0,
        },
        'inPlaceShareOfTransitions': round(float(ip[mask].sum() / max(1, tp[mask].sum())), 4),
    }


def gear_zone(Lb, Lc, grow=1):
    union = (np.abs(Lb - Lc) > 8).any(axis=0)
    pad = np.pad(union, grow)
    dil = np.zeros_like(union)
    for dy in range(2 * grow + 1):
        for dx in range(2 * grow + 1):
            dil |= pad[dy:dy + H, dx:dx + W]
    return dil


def component_sizes(mask_frame):
    """간단한 8-연결 요소 크기 목록(작은 마스크 전용)."""
    ys, xs = np.nonzero(mask_frame)
    if ys.size == 0:
        return []
    pts = set(zip(ys.tolist(), xs.tolist()))
    sizes = []
    while pts:
        seed = pts.pop()
        stack = [seed]
        n = 1
        while stack:
            y, x = stack.pop()
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    q = (y + dy, x + dx)
                    if q in pts:
                        pts.remove(q)
                        stack.append(q)
                        n += 1
        sizes.append(n)
    return sizes


def dominant_period(series, fps=60.0):
    x = np.asarray(series, dtype=np.float64)
    x = x - x.mean()
    if np.allclose(x, 0):
        return None
    n = len(x)
    ac = np.correlate(x, x, mode='full')[n - 1:]
    ac = ac / (ac[0] if ac[0] else 1)
    # lag 3..n/2 중 첫 국소 최대(주기)
    best = None
    for lag in range(3, n // 2):
        if ac[lag] > 0.1 and ac[lag] >= ac[lag - 1] and ac[lag] >= ac[lag + 1]:
            if best is None or ac[lag] > best[1]:
                best = (lag, float(ac[lag]))
            if best is not None and lag > 8:
                break
    # FFT 최대 주파수
    spec = np.abs(np.fft.rfft(x))
    freqs = np.fft.rfftfreq(n)
    spec[0] = 0
    k = int(spec.argmax())
    f = float(freqs[k])
    return {
        'autocorrLagFrames': best[0] if best else None,
        'autocorrPeak': round(best[1], 3) if best else None,
        'fftPeriodFrames': round(1.0 / f, 2) if f > 0 else None,
        'fftHz': round(f * fps, 2),
        'fftPeakShare': round(float(spec[k] / max(1e-9, spec.sum())), 3),
    }


def pixel_detail(Lc, Lb, ic, ib, y, x, t0=None, t1=None):
    sl = slice(t0, t1)
    ser_c = Lc[sl, y, x]
    ser_b = Lb[sl, y, x]
    dl = np.diff(ser_c)
    rev = 0
    last = 0
    for v in dl:
        s = 1 if v >= 2 else (-1 if v <= -2 else 0)
        if s and last and s != last:
            rev += 1
        if s:
            last = s
    return {
        'x': int(x), 'y': int(y),
        'inPlaceEventsCandidate': int(ic[:, y, x].sum()), 'inPlaceEventsBaseline': int(ib[:, y, x].sum()),
        'reversalsCandidate': int(rev),
        'lumMin': round(float(ser_c.min()), 1), 'lumMax': round(float(ser_c.max()), 1),
        'lumRange': round(float(ser_c.max() - ser_c.min()), 1),
        'maxAbsDelta': round(float(np.abs(dl).max()), 1) if dl.size else 0.0,
        'meanAbsDelta': round(float(np.abs(dl).mean()), 3) if dl.size else 0.0,
        'period': dominant_period(ser_c),
        'sampleSeries': [round(float(v), 1) for v in ser_c[:40]],
        'baselineRange': round(float(ser_b.max() - ser_b.min()), 1),
    }


def analyze_scene(Lb, Lc, mask_note, zone, state_timeline=None):
    bl = lin_from_lum(Lb)
    cl = lin_from_lum(Lc)
    tb, mb, ib = classify(bl)
    gc.collect()
    tc, mc, ic = classify(cl)
    gc.collect()
    def _summ_ratio(Ylin, ratio, mask):
        t_, m_, i_ = classify(Ylin, ratio=ratio)
        r_ = summarize(t_, m_, i_, mask)
        del t_, m_, i_
        gc.collect()
        return r_
    T = Lb.shape[0]
    rep = {
        'mask': mask_note, 'frames': int(T), 'zonePixels': int(zone.sum()),
        'wholeFrame': {'baseline': summarize(tb, mb, ib, np.ones((H, W), bool)), 'candidate': summarize(tc, mc, ic, np.ones((H, W), bool))},
        'gearZone': {'baseline': summarize(tb, mb, ib, zone), 'candidate': summarize(tc, mc, ic, zone)},
        'sensitivityResidual50pct': {'gearZone': {'baseline': _summ_ratio(bl, 0.50, zone), 'candidate': _summ_ratio(cl, 0.50, zone)}},
        'reversals': {},
        'newPersistentInPlace': {},
        'candidateInPlaceGe12': {},
        'simultaneousArea': {},
    }
    rev_all_b = reversal_counts(tb, Lb)
    rev_all_c = reversal_counts(tc, Lc)
    rev_in_b = reversal_counts(ib, Lb)
    rev_in_c = reversal_counts(ic, Lc)
    rep['reversals'] = {
        'allTransitions': {
            'baseline': {'ge6': int((rev_all_b >= 6)[zone].sum()), 'ge12': int((rev_all_b >= 12)[zone].sum())},
            'candidate': {'ge6': int((rev_all_c >= 6)[zone].sum()), 'ge12': int((rev_all_c >= 12)[zone].sum())},
        },
        'inPlaceOnly': {
            'baseline': {'ge6': int((rev_in_b >= 6)[zone].sum()), 'ge12': int((rev_in_b >= 12)[zone].sum())},
            'candidate': {'ge6': int((rev_in_c >= 6)[zone].sum()), 'ge12': int((rev_in_c >= 12)[zone].sum())},
        },
    }
    ipb = ib.sum(axis=0)
    ipc = ic.sum(axis=0)
    new_in = (ipc >= 12) & (ipb < 8) & zone
    lost_in = (ipb >= 12) & (ipc < 8) & zone
    ys, xs = np.nonzero(new_in)
    new_list = []
    for i in range(ys.size):
        d = pixel_detail(Lc, Lb, ic, ib, int(ys[i]), int(xs[i]))
        # 동시 변화 영역: 이 픽셀이 in-place 전이한 프레임의 연결 요소 크기
        comp_sizes = []
        for t in range(T - 1):
            if ic[t, ys[i], xs[i]]:
                frame_mask = ic[t] & zone
                ys2, xs2 = np.nonzero(frame_mask)
                # 국소 창(±16) 연결 요소
                y0, y1 = max(0, ys[i] - 16), min(H, ys[i] + 17)
                x0, x1 = max(0, xs[i] - 16), min(W, xs[i] + 17)
                cs = component_sizes(frame_mask[y0:y1, x0:x1])
                comp_sizes.append(max(cs) if cs else 0)
        d['sameFrameNeighborComponentMax'] = int(max(comp_sizes)) if comp_sizes else 0
        d['sameFrameNeighborComponentMean'] = round(float(np.mean(comp_sizes)), 2) if comp_sizes else 0
        # 이 프레임에 같은 연결 요소에 포함된 다른 in-place 픽셀 수(동시 변화)
        d['inPlaceEventFrames'] = [int(t + 1) for t in range(T - 1) if ic[t, ys[i], xs[i]]]
        new_list.append(d)
    rep['newPersistentInPlace'] = {
        'candidateGe12BaselineLt8': int(new_in.sum()),
        'baselineGe12CandidateLt8': int(lost_in.sum()),
        'pixels': new_list,
    }
    # 후보 전체 in-place ≥12 픽셀 요약
    ys2, xs2 = np.nonzero((ipc >= 12) & zone)
    rep['candidateInPlaceGe12'] = {
        'count': int(ys2.size),
        'sample': [{'x': int(xs2[i]), 'y': int(ys2[i]), 'events': int(ipc[ys2[i], xs2[i]]), 'baselineEvents': int(ipb[ys2[i], xs2[i]]), 'reversals': int(rev_in_c[ys2[i], xs2[i]])} for i in range(min(40, ys2.size))],
    }
    # 동시 변화 영역 크기: 프레임별 in-place 픽셀 수/연결 요소 최대/평균
    per_frame_total = [int((ic[t] & zone).sum()) for t in range(T - 1)]
    per_frame_max_comp = []
    for t in range(T - 1):
        mask_t = ic[t] & zone
        if mask_t.sum() == 0:
            per_frame_max_comp.append(0)
            continue
        if mask_t.sum() <= 4000:
            per_frame_max_comp.append(max(component_sizes(mask_t)))
        else:
            per_frame_max_comp.append(int(mask_t.sum()))
    rep['simultaneousArea'] = {
        'inPlacePixelsPerFrameMax': int(max(per_frame_total)) if per_frame_total else 0,
        'inPlacePixelsPerFrameMedian': float(np.median(per_frame_total)) if per_frame_total else 0,
        'inPlaceConnectedComponentMax': int(max(per_frame_max_comp)) if per_frame_max_comp else 0,
        'inPlaceConnectedComponentMedianOfNonZero': round(float(np.median([v for v in per_frame_max_comp if v > 0])), 1) if any(v > 0 for v in per_frame_max_comp) else 0,
        'framesWithAnyInPlace': int(sum(1 for v in per_frame_total if v > 0)),
    }
    # 게임 상태 동시 발생(게임 시퀀스만)
    if state_timeline:
        cats = {'invuln': 0, 'counterWindow': 0, 'rampage': 0, 'hurtFlash': 0, 'none': 0}
        per_frame_flag = []
        for t in range(T - 1):
            st = state_timeline[t + 1] if t + 1 < len(state_timeline) else None
            flag = {'invuln': bool(st and st.get('invuln', 0) > 0), 'counterWindow': bool(st and (st.get('overlay') == 'playerTurn' and (st.get('counterTimer') or 0) > 0)), 'rampage': bool(st and st.get('rampage')), 'hurtFlash': bool(st and (st.get('hurtFlash') or 0) > 0)}
            per_frame_flag.append(flag)
        for t in range(T - 1):
            n = int((ic[t] & zone).sum())
            if n == 0:
                continue
            f = per_frame_flag[t]
            hit = False
            for k in ('invuln', 'counterWindow', 'rampage', 'hurtFlash'):
                if f[k]:
                    cats[k] += n
                    hit = True
            if not hit:
                cats['none'] += n
        rep['coOccurrenceWithState'] = {
            'inPlacePixelEventsByState': cats,
            'stateFrames': {
                'invuln': sum(1 for f in per_frame_flag if f['invuln']),
                'counterWindow': sum(1 for f in per_frame_flag if f['counterWindow']),
                'rampage': sum(1 for f in per_frame_flag if f['rampage']),
                'hurtFlash': sum(1 for f in per_frame_flag if f['hurtFlash']),
                'none': sum(1 for f in per_frame_flag if not any(f.values())),
            },
        }
        new_frames = set()
        for p in new_list:
            new_frames.update(p['inPlaceEventFrames'])
        rep['coOccurrenceWithState']['newPersistentPixelEventState'] = {
            'frames': len(new_frames),
            'withInvuln': sum(1 for t in new_frames if per_frame_flag[t - 1]['invuln']),
            'withCounterWindow': sum(1 for t in new_frames if per_frame_flag[t - 1]['counterWindow']),
            'withRampage': sum(1 for t in new_frames if per_frame_flag[t - 1]['rampage']),
            'withHurtFlash': sum(1 for t in new_frames if per_frame_flag[t - 1]['hurtFlash']),
            'withoutAny': sum(1 for t in new_frames if not any(per_frame_flag[t - 1].values())),
        }
    return rep, (tb, mb, ib, tc, mc, ic)


def _classify_tile(L, motion, inplace):
    img = np.zeros((H, W, 3), dtype=np.uint8)
    g = np.clip(L * 0.55, 0, 255).astype(np.uint8)
    img[..., 0] = g // 2; img[..., 1] = g // 2; img[..., 2] = g // 2
    if motion.any():
        img[motion, 1] = np.maximum(img[motion, 1], 150).astype(np.uint8)
        img[motion, 0] = np.minimum(img[motion, 0], 60).astype(np.uint8)
    if inplace.any():
        img[inplace, 0] = 255; img[inplace, 1] = 70; img[inplace, 2] = 70
    return img


def panel_png(Lb, Lc, mm_b, mi_b, mm_c, mi_c, path, crop=None, scale=1):
    mb = mm_b.any(axis=0) if mm_b.ndim == 3 else mm_b
    ib = mi_b.any(axis=0) if mi_b.ndim == 3 else mi_b
    mc = mm_c.any(axis=0) if mm_c.ndim == 3 else mm_c
    ic = mi_c.any(axis=0) if mi_c.ndim == 3 else mi_c
    a = _classify_tile(Lb, mb, ib); b = _classify_tile(Lc, mc, ic)
    if crop:
        x0, y0, x1, y1 = crop
        a = a[y0:y1, x0:x1]; b = b[y0:y1, x0:x1]
    sep = np.full((a.shape[0], 4, 3), 255, dtype=np.uint8)
    im = Image.fromarray(np.concatenate([a, sep, b], axis=1))
    if scale != 1:
        im = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
    im.save(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--spin', default='/workspace/_cmd014_tmp/spinseq')
    ap.add_argument('--game', default='/workspace/_cmd014_tmp/gameseq')
    ap.add_argument('--game-meta', default='docs/data/common-perf-final-cmd014/visual/game-seq')
    ap.add_argument('--out', default='docs/data/common-perf-final-cmd014/visual/flicker-analysis.json')
    ap.add_argument('--panels-dir', default='docs/data/common-perf-final-cmd014/visual/panels')
    args = ap.parse_args()
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    os.makedirs(args.panels_dir, exist_ok=True)
    doc = {
        'generatedAt': __import__('datetime').datetime.now().isoformat(timespec='seconds'),
        'method': {
            'shiftPx': SHIFT, 'residualRatio': RESIDUAL_RATIO, 'eps': EPS,
            'definition': 'transition=WCAG 상대휘도 10% 이상 변화(어두운 쪽<0.80) · motion-explained=±4px 공간 변위로 잔차 ≤35% 설명 · in-place=그 외 같은 자리 휘도 변화',
            'note': '자동 픽셀 계측이며 사람 시각·광과민 안전을 보증하지 않는다. 사람에게 문제 점멸을 직접 노출하지 않는다. 기준선 Beta 6.3.4(85a062b) vs 현재 Beta 6.3.6(46face7).',
        },
        'frequencyCorrection': {
            'spinRadPerFrame': 0.15, 'fps': 60,
            'gearRotationHz': round(0.15 * 60 / (2 * math.pi), 3),
            'teethPassHz8': round(0.15 * 60 / (2 * math.pi) * 8, 3),
            'teethPassHz7': round(0.15 * 60 / (2 * math.pi) * 7, 3),
            'note': '톱니 8개≈11.46Hz·7개≈10.03Hz — 회전 자체가 3Hz 미만이라도 점멸 안전 근거가 될 수 없다.',
        },
        'scenes': {},
    }

    # ── 합성 회전 180프레임 ──
    spin_scenes = ['r12out', 'r12ret', 'r9', 'cluster3', 'dense8']
    for scene in spin_scenes:
        fb = [f'{scene}-f{i:03d}.png' for i in range(1, 181)]
        Lb = np.stack([load_lum(os.path.join(args.spin, 'baseline', f)) for f in fb])
        Lc = np.stack([load_lum(os.path.join(args.spin, 'cand', f)) for f in fb])
        radius = 26 if scene.startswith('r12') else (23 if scene == 'r9' else (60 if scene == 'cluster3' else 260))
        yy, xx = np.mgrid[0:H, 0:W]
        zone = gear_zone(Lb, Lc, grow=1) | (np.hypot(xx - 240, yy - 240) <= radius)
        rep180, cls = analyze_scene(Lb, Lc, f'spin {scene} 180f (0.15 rad/frame)', zone)
        # 70프레임 구간(1..70) 동일 지표 병기 — CMD-012 7개 재현 확인
        zone70 = gear_zone(Lb[:70], Lc[:70], grow=1) | (np.hypot(xx - 240, yy - 240) <= radius)
        rep70, _ = analyze_scene(Lb[:70], Lc[:70], f'spin {scene} 70f (CMD-012 비교)', zone70)
        rep180['first70Frames'] = {
            'wholeFrame': rep70['wholeFrame'], 'gearZone': rep70['gearZone'],
            'newPersistentInPlace': {'candidateGe12BaselineLt8': rep70['newPersistentInPlace']['candidateGe12BaselineLt8'], 'pixels': [{'x': p['x'], 'y': p['y'], 'inPlaceEventsCandidate': p['inPlaceEventsCandidate'], 'inPlaceEventsBaseline': p['inPlaceEventsBaseline']} for p in rep70['newPersistentInPlace']['pixels']]},
        }
        doc['scenes'][f'spin-{scene}'] = rep180
        # 패널: 누적 분류(전체 180프레임) 확대 + 후보/기준선 비교
        tb, mb, ib, tc, mc, ic = cls
        if scene in ('r12out', 'r12ret', 'r9'):
            panel_png(Lb[0], Lc[0], mb, ib, mc, ic, os.path.join(args.panels_dir, f'spin-{scene}-180f-classify-zoom4x.png'), crop=(196, 196, 284, 284), scale=4)
        else:
            panel_png(Lb[0], Lc[0], mb, ib, mc, ic, os.path.join(args.panels_dir, f'spin-{scene}-180f-classify.png'))
        print('spin', scene, 'done: new', rep180['newPersistentInPlace']['candidateGe12BaselineLt8'], 'candInPlace>=12', rep180['candidateInPlaceGe12']['count'])
        del Lb, Lc, cls, tb, mb, ib, tc, mc, ic
        gc.collect()

    # ── 게임 180tick 시퀀스 ──
    game_scenes = ['seq-practice-throw', 'seq-practice-throw-enhanced', 'seq-practice-rotor', 'seq-playtest12', 'seq-diff-impossible']
    for sc in game_scenes:
        fb = [f'{sc}-t{i:04d}.png' for i in range(1, 181)]
        Lb = np.stack([load_lum(os.path.join(args.game, 'v634', f)) for f in fb])
        Lc = np.stack([load_lum(os.path.join(args.game, 'v636', f)) for f in fb])
        zone = gear_zone(Lb, Lc, grow=1)
        timeline = None
        meta_file = os.path.join(args.game_meta, 'v636', 'result.json')
        if os.path.exists(meta_file):
            meta = json.load(open(meta_file, encoding='utf-8'))
            fr = [x for x in meta.get('seqFrames', []) if x.get('scenario') == sc]
            fr.sort(key=lambda x: x['tickWanted'])
            if fr:
                timeline = [x.get('state') for x in fr]
        rep180, cls = analyze_scene(Lb, Lc, f'game {sc} tick 1..180', zone, timeline)
        rep70, _ = analyze_scene(Lb[:70], Lc[:70], f'game {sc} tick 1..70 (CMD-012 비교)', gear_zone(Lb[:70], Lc[:70], grow=1))
        rep180['first70Frames'] = {
            'wholeFrame': rep70['wholeFrame'], 'gearZone': rep70['gearZone'],
            'newPersistentInPlace': {'candidateGe12BaselineLt8': rep70['newPersistentInPlace']['candidateGe12BaselineLt8'], 'pixels': [{'x': p['x'], 'y': p['y'], 'inPlaceEventsCandidate': p['inPlaceEventsCandidate'], 'inPlaceEventsBaseline': p['inPlaceEventsBaseline']} for p in rep70['newPersistentInPlace']['pixels']]},
        }
        doc['scenes'][f'game-{sc}'] = rep180
        tb, mb, ib, tc, mc, ic = cls
        panel_png(Lb[29], Lc[29], mb, ib, mc, ic, os.path.join(args.panels_dir, f'game-{sc}-180t-classify-zoom240.png'), crop=(120, 120, 360, 360), scale=2)
        print('game', sc, 'done: zone', int(zone.sum()), 'new', rep180['newPersistentInPlace']['candidateGe12BaselineLt8'], 'candInPlace>=12', rep180['candidateInPlaceGe12']['count'])
        del Lb, Lc, cls, tb, mb, ib, tc, mc, ic
        gc.collect()

    with open(args.out, 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
    print('saved', args.out)


if __name__ == '__main__':
    main()
