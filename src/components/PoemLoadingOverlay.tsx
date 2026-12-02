/**
 * 古风水墨加载过渡界面
 * 用于色彩详情页展开更多诗词时的加载过渡，风格与站点一致、克制不花哨
 */
export function PoemLoadingOverlay() {
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-background/85 backdrop-blur-[2px] rounded-lg">
      {/* 水墨旋转环 + 朱红印章「诗」字 */}
      <div className="relative w-16 h-16 mb-5">
        <div className="absolute inset-0 rounded-full border-2 border-primary/15" />
        <div
          className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin"
          style={{ animationDuration: '1.4s' }}
        />
        <div className="absolute inset-2.5 rounded-md bg-primary/10 border border-primary/30 flex items-center justify-center">
          <span className="font-kai text-xl text-primary font-semibold">诗</span>
        </div>
      </div>
      <p className="font-song text-sm text-foreground/80 animate-pulse">
        诗卷徐徐展开，墨香渐浓…
      </p>
      <p className="font-song text-xs text-muted-foreground mt-1">
        正在为您铺展更多诗词
      </p>
    </div>
  );
}