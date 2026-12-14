import { useSearchParams } from 'react-router'

import { PageTitle } from '@/components/PageTitle'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

import { HotlinesTab } from './HotlinesTab'
import { KeywordsTab } from './KeywordsTab'
import { PromptsTab } from './PromptsTab'
import { QuotesTab } from './QuotesTab'
import { SettingsTab } from './SettingsTab'

const TABS = [
  ['keywords', 'Từ khóa nguy hiểm'],
  ['prompts', 'Câu hỏi gợi ý AI'],
  ['quotes', 'Câu luận quẻ'],
  ['hotlines', 'Đường dây nóng SOS'],
  ['settings', 'Thông số vận hành'],
] as const
type Tab = (typeof TABS)[number][0]

/** SCR-ADM-05: cấu hình hệ thống. Mỗi thay đổi được backend ghi vào nhật ký nhóm Quản trị. */
export function ConfigPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: Tab = TABS.find(([value]) => value === raw)?.[0] ?? 'keywords'

  return (
    <div className="grid gap-4">
      <PageTitle>Cấu hình hệ thống</PageTitle>
      <Tabs value={tab} onValueChange={(value) => setParams({ tab: value })}>
        <TabsList className="h-auto flex-wrap justify-start">
          {TABS.map(([value, label]) => (
            <TabsTrigger key={value} value={value} className="min-h-11">
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="keywords">
          <KeywordsTab />
        </TabsContent>
        <TabsContent value="prompts">
          <PromptsTab />
        </TabsContent>
        <TabsContent value="quotes">
          <QuotesTab />
        </TabsContent>
        <TabsContent value="hotlines">
          <HotlinesTab />
        </TabsContent>
        <TabsContent value="settings">
          <SettingsTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}
