// ============================================
// TODO APP COMPONENT
// ============================================

import { FC, useEffect, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { SignedIn, SignedOut, useSession } from '@clerk/clerk-react'
import { useFilter, useAuthSync } from '@/hooks'
import { useTasks } from '@/hooks/useTasks'
import { useTags } from '@/hooks/useTags'
import { Header } from './Header'
import { TodoBoard } from './TodoBoard'
import { NewTaskModal } from './NewTaskModal'
import { BlockTaskModal } from './BlockTaskModal'
import { DonePanel } from './DonePanel'
import { PlansDrawer } from './PlansDrawer'
import type { PlansSession } from '@/api/plans'
import { SignInPage } from './SignInPage'
import { WeeklyGoals } from './WeeklyGoals'
import { get } from '@/api'
import { mergeTagsWithTaskUsage } from '@/todo/types'
import type { TagConfig, Task } from '@/todo/types'
import '@/styles/todo.css'

const VersionTag: FC = () => {
  const { data } = useQuery({
    queryKey: ['health'],
    queryFn: () => get<{ status: string; commit: string }>('/health'),
    staleTime: 5 * 60_000,
    retry: false,
  })
  const backend = data?.commit ?? '…'
  const backendShort = backend.length > 7 ? backend.slice(0, 7) : backend
  return (
    <div className="version-tag" title={`web ${__APP_VERSION__} · api ${backend}`}>
      {__APP_VERSION__} · {backendShort}
    </div>
  )
}

// ============================================
// TODO CONTENT
// ============================================

export const TodoWorkspace: FC<{ isReady: boolean; account?: ReactNode; plansSession: PlansSession }> = ({ isReady, account, plansSession }) => {
  const { activeFilter, clear: clearFilter } = useFilter()
  const taskQuery = useTasks(isReady)
  const tasks = taskQuery.data ?? []
  const { data: tags = [] } = useTags(isReady)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalColumnId, setModalColumnId] = useState<string>('todo')
  const [blockingTask, setBlockingTask] = useState<Task | null>(null)
  const [isDonePanelOpen, setIsDonePanelOpen] = useState(false)

  const doneTasks = tasks.filter(t => t.columnId === 'done')
  const availableTags: TagConfig[] = mergeTagsWithTaskUsage(tags, tasks)

  const handleNewTask = () => {
    setModalColumnId('todo')
    setIsModalOpen(true)
  }

  const handleAddTaskToColumn = (columnId: string) => {
    setModalColumnId(columnId)
    setIsModalOpen(true)
  }

  const handleBlockTask = (task: Task) => {
    setBlockingTask(task)
  }

  if (!isReady) {
    return <div className="loading">Loading...</div>
  }

  return (
    <>
      <Header
        account={account}
        activeFilter={activeFilter}
        availableTags={availableTags}
        onClearFilter={clearFilter}
        onNewTask={handleNewTask}
        doneCount={taskQuery.data && doneTasks.length}
        onOpenDone={() => setIsDonePanelOpen(true)}
        plans={<PlansDrawer key={plansSession.id} session={plansSession} />}
      />

      <WeeklyGoals enabled={isReady} />

      {taskQuery.isError && (
        <div className="todo-error" role="alert">
          Couldn’t load tasks. <button disabled={taskQuery.isFetching} onClick={() => taskQuery.refetch()}>Retry tasks</button>
        </div>
      )}
      {taskQuery.isLoading && <div role="status">Loading tasks…</div>}
      {taskQuery.data && (
        <TodoBoard
          tasks={taskQuery.data}
          activeFilter={activeFilter}
          availableTags={availableTags}
          onAddTask={handleAddTaskToColumn}
          onBlockTask={handleBlockTask}
        />
      )}

      <NewTaskModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        availableTags={availableTags}
        columnId={modalColumnId}
      />

      <BlockTaskModal
        isOpen={blockingTask !== null}
        onClose={() => setBlockingTask(null)}
        task={blockingTask}
        allTasks={tasks}
      />

      <DonePanel
        isOpen={isDonePanelOpen}
        onClose={() => setIsDonePanelOpen(false)}
        tasks={doneTasks}
      />
    </>
  )
}

const TodoContent: FC = () => {
  const { isReady } = useAuthSync()
  const { session } = useSession()
  if (!session) return <div className="loading">Loading...</div>
  return <TodoWorkspace isReady={isReady} plansSession={session} />
}

// ============================================
// TODO APP
// ============================================

export const TodoApp: FC = () => {
  useEffect(() => {
    document.title = 'FOCUS'
  }, [])

  return (
    <>
      <SignedOut>
        <SignInPage />
      </SignedOut>
      <SignedIn>
        <div className="todo-container">
          <TodoContent />
          <VersionTag />
        </div>
      </SignedIn>
    </>
  )
}
