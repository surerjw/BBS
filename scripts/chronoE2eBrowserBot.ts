/** 브라우저 인페이지 봇 번들(의존 지연 0). scene의 bullets·boss.blades·player로 planFromView를 호출한다. */
import { planFromView, type BotCfg } from './chronoE2eBot';

export function chooseForScene(scene: { bullets: unknown[]; boss: { blades: unknown[] }; player: { x: number; y: number }; overlay: string }, cfg: BotCfg) {
  return planFromView(
    {
      bullets: scene.bullets as never,
      blades: scene.boss.blades as never,
      px: scene.player.x,
      py: scene.player.y,
      speed: scene.overlay === 'playerTurn' ? 4.2 : 2.6,
    },
    cfg,
  );
}
