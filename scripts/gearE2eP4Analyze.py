#!/usr/bin/env python3
"""CMD-20261225-018 P4 — 기어 나이트 시각 안정성 추적 분석 (VISUAL_FLICKER_FOLLOWUP_PENDING 재포함).

기존 CMD-014 분석기(commonPerfFinalCmd014VisualAnalyze.py)의 함수를 그대로 불러
  기준선 Beta 6.3.4(85a062b · 벡터) vs 현재 Beta 6.3.7(1d5b050 · 2× 스프라이트 + 벡터)
동일 tick 캡처(가상 rAF 60Hz · 고정 시드)에 적용한다.
전이 정의: WCAG 상대휘도 10% 이상 변화(어두운 쪽<0.80) · 이동 경계 통과=±4px 공간 변위로 잔차 ≤35% 설명 ·
고정 위치 변화=그 외. 자동 픽셀 계측이며 사람 시각·광과민 안전 보증이 아니다.
"""
import argparse, importlib.util, json, os, sys
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('cmd014', os.path.join(ROOT, 'scripts', 'commonPerfFinalCmd014VisualAnalyze.py'))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--seq-root', default='/workspace/_geark18_tmp/gameseq')
    ap.add_argument('--meta-root', default=os.path.join(ROOT, 'docs/data/gearknight-e2e-cmd018/p4/visual/game-seq'))
    ap.add_argument('--out', default=os.path.join(ROOT, 'docs/data/gearknight-e2e-cmd018/p4/visual/flicker-analysis.json'))
    ap.add_argument('--panels-dir', default=os.path.join(ROOT, 'docs/data/gearknight-e2e-cmd018/p4/visual/panels'))
    ap.add_argument('--scenes', default='seq-playtest12,seq-playtest12-s4,seq-hit-rotor,seq-practice-rotor,seq-practice-slash-enhanced,seq-practice-throw,seq-practice-throw-enhanced,seq-playtest12-fxoff')
    ap.add_argument('--only', default='')
    args = ap.parse_args()
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    os.makedirs(args.panels_dir, exist_ok=True)
    if os.path.exists(args.out):
        try:
            prev = json.load(open(args.out, encoding='utf-8'))
        except Exception:
            prev = {}
    else:
        prev = {}
    doc = {
        'generatedAt': __import__('datetime').datetime.now().isoformat(timespec='seconds'),
        'method': {
            'shiftPx': m.SHIFT, 'residualRatio': m.RESIDUAL_RATIO, 'eps': m.EPS,
            'definition': 'transition=WCAG 상대휘도 10% 이상 변화(어두운 쪽<0.80) · motion-explained=±4px 공간 변위로 잔차 ≤35% 설명(이동 경계 통과) · in-place=그 외 같은 자리 휘도 변화',
            'baseline': 'Beta 6.3.4 85a062b (벡터 기어 렌더)',
            'candidate': 'Beta 6.3.7 1d5b050 / src af38d23 (6.3.5 래스터 캐시 + 6.3.6 반격 라벨 캐시)',
            'note': '자동 픽셀 계측이며 사람 시각·광과민 안전을 보증하지 않는다. 사람에게 문제 점멸을 직접 노출하지 않는다.',
        },
        'scenes': {},
    }
    if prev.get('scenes'):
        doc['scenes'].update(prev['scenes'])
    meta_c = json.load(open(os.path.join(args.meta_root, 'v637', 'result.json'), encoding='utf-8'))
    meta_b = json.load(open(os.path.join(args.meta_root, 'v634', 'result.json'), encoding='utf-8'))
    seqs = [s for s in args.scenes.split(',') if s]
    only = set(x for x in args.only.split(',') if x)
    for sc in seqs:
        if only and sc not in only:
            continue
        fc = meta_c['scenarios'].get(sc, {}).get('digest', {}).get('sha256')
        fb = meta_b['scenarios'].get(sc, {}).get('digest', {}).get('sha256')
        state_equal = fc is not None and fc == fb
        # 프레임 목록(240프레임 시나리오는 181프레임 창 선택)
        fr_c = sorted([x for x in meta_c['seqFrames'] if x.get('scenario') == sc], key=lambda x: x['tickWanted'])
        ncap = len(fr_c)
        start = 0
        win_n = min(ncap, 180)
        hit_info = None
        if ncap > 180:
            win_n = 181
            # 첫 피격(hurtFlash>0 또는 hp 감소) 앞 40프레임을 창 시작으로
            hit_i = None
            for i, x in enumerate(fr_c):
                st = x.get('state') or {}
                if (st.get('hurtFlash') or 0) > 0 or (i > 0 and (st.get('hp') or 5) < ((fr_c[i-1].get('state') or {}).get('hp') or 5)):
                    hit_i = i
                    break
            start = max(0, (hit_i if hit_i is not None else 0) - 40)
            start = min(start, ncap - 181)
            hit_info = {'firstHitCaptureIndex': hit_i, 'windowStart': start + 1, 'windowEnd': start + 181, 'hitState': (fr_c[hit_i].get('state') if hit_i is not None else None)}
        names = [f'{sc}-t{fr_c[start + i]["tickWanted"]:04d}.png' for i in range(win_n)]
        p_b = os.path.join(args.seq_root, 'v634')
        p_c = os.path.join(args.seq_root, 'v637')
        # 기준선/후보 픽셀 차이(벡터 vs 스프라이트 렌더 차이)
        diff_max = 0.0
        diff_pix = 0
        Lb = []
        Lc = []
        for i, name in enumerate(names):
            rga = m.load_rgba(os.path.join(p_b, name))
            rgc = m.load_rgba(os.path.join(p_c, name))
            if i == 0:
                d = np.abs(rgc - rga)
                diff_max = float(d.max())
                diff_pix = int((d.max(axis=-1) > 0).sum())
            Lb.append(m.load_lum(os.path.join(p_b, name)))
            Lc.append(m.load_lum(os.path.join(p_c, name)))
        Lb = np.stack(Lb); Lc = np.stack(Lc)
        zone = m.gear_zone(Lb, Lc, grow=1)
        rep, cls = m.analyze_scene(Lb, Lc, f'game {sc} {win_n}f window', zone)
        rep['pixelDiffBaselineVsCandidate'] = {'maxChannelDiff': round(diff_max, 2), 'changedPixels': diff_pix, 'changedRatio': round(diff_pix / (480 * 480), 5)}
        rep['stateDigestEqual'] = state_equal
        rep['captureWindow'] = {'capturedFrames': ncap, 'windowStart': start + 1, 'windowEnd': start + win_n, 'windowFrames': win_n, **({'hitInfo': hit_info} if hit_info else {})}
        # 시각 상태 요약(피격·무적·회전기어·검격 등)
        sts = [x.get('state') or {} for x in fr_c[start:start + win_n]]
        rep['stateSummary'] = {
            'maxThrown': max((s.get('thrown') or 0) for s in sts),
            'maxRotors': max((s.get('rotors') or 0) for s in sts),
            'maxSlashes': max((s.get('slashes') or 0) for s in sts),
            'maxChainGears': max((s.get('chainGears') or 0) for s in sts),
            'hurtFlashFrames': sum(1 for s in sts if (s.get('hurtFlash') or 0) > 0),
            'invulnFrames': sum(1 for s in sts if (s.get('invuln') or 0) > 0),
            'hpMin': min((s.get('hp') if s.get('hp') is not None else 5) for s in sts),
        }
        # 프레임당 Canvas 호출(성능 경량 지표): 후보/기준선
        calls_b = [x.get('frameCalls') or 0 for x in fr_c if x.get('frameCalls')]
        calls_c = [x.get('frameCalls') or 0 for x in meta_c['seqFrames'] if x.get('scenario') == sc][:0]
        meta_calls = [x.get('frameCalls') or 0 for x in fr_c]
        meta_b_frames = sorted([x for x in meta_b['seqFrames'] if x.get('scenario') == sc], key=lambda x: x['tickWanted'])
        calls_base = [x.get('frameCalls') or 0 for x in meta_b_frames]
        rep['canvasCallsPerFrame'] = {
            'baselineMean': round(float(np.mean(calls_base)), 1) if calls_base else None,
            'candidateMean': round(float(np.mean(meta_calls)), 1) if meta_calls else None,
            'candidateFrames': len(meta_calls) if meta_calls else None,
        }
        doc['scenes'][sc] = rep
        # 패널(가운데 프레임)
        tb, mb, ib, tc, mc, ic = cls
        pi = min(60, win_n - 2)
        m.panel_png(Lb[pi], Lc[pi], mb, ib, mc, ic, os.path.join(args.panels_dir, f'game-{sc}-classify.png'))
        print('scene', sc, 'stateEqual', state_equal, 'diff', rep['pixelDiffBaselineVsCandidate'],
              'cand fixed>=12', rep['candidateInPlaceGe12']['count'],
              'newPersistent', rep['newPersistentInPlace']['candidateGe12BaselineLt8'],
              'calls', rep['canvasCallsPerFrame'], 'states', rep['stateSummary'], flush=True)
        del Lb, Lc, cls, tb, mb, ib, tc, mc, ic
        import gc; gc.collect()
    with open(args.out, 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
    print('saved', args.out)

if __name__ == '__main__':
    main()
