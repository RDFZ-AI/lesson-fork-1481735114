export function TopBar() {
  return (
    <header className="flex items-center justify-between px-1 pb-4 pt-5">
      <div className="flex items-center gap-3.5">
        <div className="grid h-[50px] w-[50px] place-items-center rounded-[14px] bg-primary-soft text-[26px]">
          ⚗️
        </div>
        <div>
          <h1 className="m-0 text-[22px] font-semibold tracking-wide">化学启思</h1>
          <p className="m-0 mt-0.5 text-[13px] text-ink-muted">
            先思考，后解析 · 培养独立思考的化学学习伙伴
          </p>
        </div>
      </div>

    </header>
  )
}
