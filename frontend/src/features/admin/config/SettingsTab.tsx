import { useMutation, useQuery } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { FormField } from '@/components/FormField'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { formatDate, formatDateTime } from '@/lib/format'

import { configsQuery, useRefreshAdmin, type SystemConfig } from '../queries'
import {
  intProblem,
  isTimes,
  isWorkingHours,
  SETTING_GROUPS,
  SETTINGS,
  timesProblem,
  WEEKDAYS,
  workingHoursProblems,
  type IntSetting,
  type WorkingHours,
} from './settings'

function useSaveConfig(key: string, label: string) {
  const refresh = useRefreshAdmin()
  return useMutation({
    mutationFn: async (value: unknown) =>
      unwrap(await api.PUT('/admin/system-configs/{key}', { params: { path: { key } }, body: { value } })),
    onSuccess: async () => {
      toast.success(`Đã lưu “${label}”.`)
      await refresh()
    },
  })
}

/** Lỗi `422` của backend gắn ở `value` hoặc `value.<trường>`: hiện câu đó; lỗi khác hiện câu chung. */
function saveError(error: unknown): string | null {
  if (!error) return null
  if (error instanceof ApiError) {
    const field = Object.entries(error.fieldErrors()).find(([name]) => name === 'value' || name.startsWith('value.'))
    if (field) return field[1]
  }
  return errorMessage(error)
}

function Updated({ at }: { at: string }) {
  return <p className="text-xs text-muted-foreground">Cập nhật lúc {formatDateTime(at)}</p>
}

function SaveButton({ label, pending, disabled }: { label: string; pending: boolean; disabled?: boolean }) {
  return (
    <Button type="submit" size="sm" className="min-h-11" aria-label={`Lưu ${label}`} disabled={pending || disabled}>
      Lưu
    </Button>
  )
}

function IntEditor({ config, setting }: { config: SystemConfig; setting: IntSetting }) {
  const [draft, setDraft] = useState(String(config.value))
  const [problem, setProblem] = useState<string | null>(null)
  const save = useSaveConfig(config.key, setting.label)

  return (
    <form
      noValidate
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        const found = intProblem(setting, draft)
        setProblem(found)
        if (!found) save.mutate(Number(draft))
      }}
    >
      <FormField
        label={`${setting.label} (${setting.unit})`}
        type="number"
        inputMode="numeric"
        min={setting.min}
        max={setting.max}
        step={1}
        className="max-w-40"
        value={draft}
        hint={`${setting.hint} Từ ${setting.min} đến ${setting.max} ${setting.unit}.`}
        error={problem ?? saveError(save.error) ?? undefined}
        onChange={(event) => {
          setDraft(event.target.value)
          setProblem(null)
          save.reset()
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <SaveButton label={setting.label} pending={save.isPending} disabled={draft.trim() === String(config.value)} />
        <Updated at={config.updatedAt} />
      </div>
    </form>
  )
}

function Group({ legend, children, error }: { legend: string; children: ReactNode; error?: string | undefined }) {
  const id = useId()
  return (
    <fieldset className="grid gap-2" aria-describedby={error ? id : undefined}>
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      {children}
      {error ? (
        <p id={id} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}

function WorkingHoursEditor({ config, initial }: { config: SystemConfig; initial: WorkingHours }) {
  const label = SETTINGS.working_hours?.label ?? config.key
  const [value, setValue] = useState(initial)
  const [newHoliday, setNewHoliday] = useState('')
  const [problems, setProblems] = useState<Record<string, string>>({})
  const save = useSaveConfig(config.key, label)
  const update = (next: WorkingHours) => {
    setValue(next)
    setProblems({})
    save.reset()
  }
  const setShift = (index: number, part: 0 | 1, time: string) =>
    update({
      ...value,
      shifts: value.shifts.map((shift, at) =>
        at === index ? (part === 0 ? [time, shift[1]] : [shift[0], time]) : shift,
      ),
    })

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const found = workingHoursProblems(value)
        setProblems(found)
        if (Object.keys(found).length > 0) return
        save.mutate({
          ...value,
          days: [...value.days].sort((left, right) => left - right),
          holidays: [...new Set(value.holidays)].sort(),
        })
      }}
    >
      <p className="text-sm text-muted-foreground">
        {SETTINGS.working_hours?.hint} Múi giờ: {value.timezone}.
      </p>
      <Group legend="Ngày làm việc" error={problems.days}>
        <div className="flex flex-wrap gap-x-4">
          {WEEKDAYS.map(([day, name]) => (
            <label key={day} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className="size-5"
                checked={value.days.includes(day)}
                onChange={(event) =>
                  update({
                    ...value,
                    days: event.target.checked ? [...value.days, day] : value.days.filter((item) => item !== day),
                  })
                }
              />
              {name}
            </label>
          ))}
        </div>
      </Group>
      <Group legend="Ca làm việc (theo thứ tự trong ngày)" error={problems.shifts}>
        {value.shifts.map(([start, end], index) => (
          <div key={index} className="grid gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-12 text-sm">Ca {index + 1}</span>
              <Input
                type="time"
                aria-label={`Ca ${index + 1} bắt đầu`}
                className="w-32"
                value={start}
                aria-invalid={problems[`shift-${index}`] ? true : undefined}
                onChange={(event) => setShift(index, 0, event.target.value)}
              />
              <span aria-hidden>–</span>
              <Input
                type="time"
                aria-label={`Ca ${index + 1} kết thúc`}
                className="w-32"
                value={end}
                aria-invalid={problems[`shift-${index}`] ? true : undefined}
                onChange={(event) => setShift(index, 1, event.target.value)}
              />
              {value.shifts.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label={`Bỏ ca ${index + 1}`}
                  onClick={() => update({ ...value, shifts: value.shifts.filter((_, at) => at !== index) })}
                >
                  <X aria-hidden />
                </Button>
              ) : null}
            </div>
            {problems[`shift-${index}`] ? (
              <p className="text-sm text-destructive">{problems[`shift-${index}`]}</p>
            ) : null}
          </div>
        ))}
        {value.shifts.length < 4 ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 w-fit"
            onClick={() => update({ ...value, shifts: [...value.shifts, ['', '']] })}
          >
            <Plus aria-hidden />
            Thêm ca
          </Button>
        ) : null}
      </Group>
      <Group legend="Ngày nghỉ lễ (đồng hồ SOS không chạy)" error={problems.holidays}>
        {value.holidays.length === 0 ? <p className="text-sm text-muted-foreground">Chưa có ngày nghỉ nào.</p> : null}
        <ul className="flex flex-wrap gap-2">
          {[...value.holidays].sort().map((day) => (
            <li key={day} className="flex items-center gap-1 rounded-full border ps-3 text-sm">
              {formatDate(day)}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 rounded-full"
                aria-label={`Bỏ ngày nghỉ ${formatDate(day)}`}
                onClick={() => update({ ...value, holidays: value.holidays.filter((item) => item !== day) })}
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Input
            type="date"
            aria-label="Ngày nghỉ mới"
            className="w-44"
            value={newHoliday}
            onChange={(event) => setNewHoliday(event.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={!newHoliday || value.holidays.includes(newHoliday)}
            onClick={() => {
              update({ ...value, holidays: [...value.holidays, newHoliday] })
              setNewHoliday('')
            }}
          >
            <Plus aria-hidden />
            Thêm ngày nghỉ
          </Button>
        </div>
      </Group>
      {save.error ? <FormError>{saveError(save.error)}</FormError> : null}
      <div className="flex flex-wrap items-center gap-3">
        <SaveButton label={label} pending={save.isPending} />
        <Updated at={config.updatedAt} />
      </div>
    </form>
  )
}

function TimesEditor({ config, initial }: { config: SystemConfig; initial: string[] }) {
  const setting = SETTINGS.email_digest_times
  const label = setting?.label ?? config.key
  const max = setting?.kind === 'times' ? setting.max : 6
  const [times, setTimes] = useState(initial)
  const [problem, setProblem] = useState<string | null>(null)
  const save = useSaveConfig(config.key, label)
  const update = (next: string[]) => {
    setTimes(next)
    setProblem(null)
    save.reset()
  }

  return (
    <form
      noValidate
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        const found = timesProblem(times)
        setProblem(found)
        if (!found) save.mutate([...times].sort())
      }}
    >
      <Group legend={label} error={problem ?? saveError(save.error) ?? undefined}>
        <p className="text-sm text-muted-foreground">
          {setting?.hint} Tối đa {max} mốc, tự xếp theo giờ khi lưu.
        </p>
        {times.map((time, index) => (
          <div key={index} className="flex items-center gap-2">
            <Input
              type="time"
              aria-label={`Mốc ${index + 1}`}
              className="w-32"
              value={time}
              onChange={(event) => update(times.map((item, at) => (at === index ? event.target.value : item)))}
            />
            {times.length > 1 ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={`Bỏ mốc ${index + 1}`}
                onClick={() => update(times.filter((_, at) => at !== index))}
              >
                <X aria-hidden />
              </Button>
            ) : null}
          </div>
        ))}
        {times.length < max ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 w-fit"
            onClick={() => update([...times, ''])}
          >
            <Plus aria-hidden />
            Thêm mốc
          </Button>
        ) : null}
      </Group>
      <div className="flex flex-wrap items-center gap-3">
        <SaveButton label={label} pending={save.isPending} />
        <Updated at={config.updatedAt} />
      </div>
    </form>
  )
}

/** Khóa không sửa được ở giao diện (do đội kỹ thuật quản lý, hoặc giao diện chưa biết kiểu). */
function ReadOnly({ config, label, text }: { config: SystemConfig; label: string; text: ReactNode }) {
  return (
    <div className="grid gap-1">
      <h3 className="text-sm font-medium">{label}</h3>
      <div>{text}</div>
      <p className="text-sm text-muted-foreground">
        {config.editable ? 'Giao diện chưa hỗ trợ sửa thông số này.' : 'Do đội kỹ thuật quản lý, không sửa ở đây.'}
      </p>
      <Updated at={config.updatedAt} />
    </div>
  )
}

function Raw({ value }: { value: unknown }) {
  return <pre className="overflow-x-auto rounded-lg bg-muted p-2 text-xs">{JSON.stringify(value, null, 2)}</pre>
}

function SettingRow({ config }: { config: SystemConfig }) {
  const setting = SETTINGS[config.key]
  if (!setting) return <ReadOnly config={config} label={config.key} text={<Raw value={config.value} />} />
  if (setting.kind === 'choice') {
    const text = typeof config.value === 'string' ? (setting.choices[config.value] ?? config.value) : null
    return <ReadOnly config={config} label={setting.label} text={text ?? <Raw value={config.value} />} />
  }
  if (!config.editable) return <ReadOnly config={config} label={setting.label} text={<Raw value={config.value} />} />
  if (setting.kind === 'int' && Number.isInteger(config.value)) return <IntEditor config={config} setting={setting} />
  if (setting.kind === 'workingHours' && isWorkingHours(config.value))
    return <WorkingHoursEditor config={config} initial={config.value} />
  if (setting.kind === 'times' && isTimes(config.value)) return <TimesEditor config={config} initial={config.value} />
  return <ReadOnly config={config} label={setting.label} text={<Raw value={config.value} />} />
}

/** Thông số vận hành. Mỗi thông số lưu riêng; backend kiểm lại giới hạn và ghi nhật ký. */
export function SettingsTab() {
  const configs = useQuery(configsQuery)
  if (configs.isPending)
    return (
      <p role="status" className="text-muted-foreground">
        Đang tải…
      </p>
    )
  if (configs.isError)
    return (
      <p role="alert" className="text-destructive">
        {errorMessage(configs.error)}
      </p>
    )

  const byKey = new Map(configs.data.map((config) => [config.key, config]))
  const known = new Set(SETTING_GROUPS.flatMap((group) => group.keys))
  const others = configs.data.filter((config) => !known.has(config.key))
  const row = (config: SystemConfig) => (
    // Đổi `updatedAt` sau khi lưu thì dựng lại ô nhập từ giá trị mới.
    <div
      key={`${config.key}-${config.updatedAt}`}
      className="border-t pt-4 first-of-type:border-t-0 first-of-type:pt-0"
    >
      <SettingRow config={config} />
    </div>
  )

  return (
    <div className="grid gap-4">
      {SETTING_GROUPS.map((group) => {
        const items = group.keys.flatMap((key) => byKey.get(key) ?? [])
        return items.length === 0 ? null : (
          <Panel key={group.title} title={group.title}>
            {items.map(row)}
          </Panel>
        )
      })}
      {others.length > 0 ? <Panel title="Thông số khác">{others.map(row)}</Panel> : null}
    </div>
  )
}
