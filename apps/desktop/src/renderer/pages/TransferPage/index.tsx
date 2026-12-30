import { useState } from 'react'
import { NightSky } from '@bitdrop/components'
import { SceneContext, Settings, Sidebar, type TransferTab } from '../../components'
import { isSidebarCollapsed, setSidebarCollapsed } from '../../lifecycle/sidebarStorage'
import { GroupsPage, ReceivePage, SendPage } from '..'

export default function TransferPage({
  version,
  activeTab,
  onTabChange
}: {
  version: string
  activeTab: TransferTab
  onTabChange: (tab: TransferTab) => void
}) {
  const [collapsed, setCollapsed] = useState(() => isSidebarCollapsed())

  const [scene, setScene] = useState<HTMLElement | null>(null)

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev
      setSidebarCollapsed(next)
      return next
    })
  }

  return (
    <div className='app-backdrop flex h-screen w-full text-text-primary'>
      <NightSky />
      <Sidebar
        collapsed={collapsed}
        activeTab={activeTab}
        onSelect={onTabChange}
        onToggleCollapsed={toggleCollapsed}
      />

      <main className='relative flex min-h-0 min-w-0 flex-1 flex-col'>
        <div ref={setScene} className='pointer-events-none absolute inset-0' />
        <div className='h-11 w-full shrink-0' style={{ WebkitAppRegion: 'drag' }} />

        <section className='relative flex min-h-0 flex-1 flex-col px-10 pb-[30px] pt-2 max-[820px]:px-6'>
          <div className='mx-auto flex min-h-0 w-full max-w-[920px] flex-1 flex-col'>
            <SceneContext value={scene}>
              {activeTab === 'send' ? <SendPage /> : null}
              {activeTab === 'receive' ? <ReceivePage /> : null}
              {activeTab === 'groups' ? <GroupsPage /> : null}
            </SceneContext>
          </div>
        </section>
      </main>

      <Settings version={version} />
    </div>
  )
}
