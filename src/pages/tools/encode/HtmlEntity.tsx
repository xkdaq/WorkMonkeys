import { useMemo, useState } from 'react'
import ToolShell from '../../../components/ToolShell'
import { Button, ClearButton, CopyButton, Panel, Segmented, TextArea, Toolbar } from '../../../components/ui'

type Dir = 'enc' | 'dec'

const NAMED: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

function encodeBasic(s: string) {
  return s.replace(/[&<>"']/g, (c) => NAMED[c] ?? c)
}

function encodeAll(s: string) {
  return Array.from(s)
    .map((ch) => {
      if (NAMED[ch]) return NAMED[ch]
      const cp = ch.codePointAt(0)!
      return cp > 127 ? `&#${cp};` : ch
    })
    .join('')
}

function decodeEntities(s: string) {
  const el = document.createElement('textarea')
  el.innerHTML = s
  return el.value
}

export default function HtmlEntity() {
  const [dir, setDir] = useState<Dir>('enc')
  const [all, setAll] = useState(false)
  const [input, setInput] = useState('')

  const out = useMemo(() => {
    if (!input) return ''
    if (dir === 'dec') return decodeEntities(input)
    return all ? encodeAll(input) : encodeBasic(input)
  }, [input, dir, all])

  return (
    <ToolShell title="HTML 实体" desc="把 < > & 等字符转成实体，或把实体还原成原文。解码走浏览器原生解析，支持全部具名实体。">
      <Toolbar>
        <Segmented
          value={dir}
          onChange={setDir}
          options={[
            { value: 'enc', label: '编码' },
            { value: 'dec', label: '解码' },
          ]}
        />
        {dir === 'enc' && (
          <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-muted select-none">
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
            连同非 ASCII 一起转成 &amp;#NNN;
          </label>
        )}
        <div className="flex-1" />
        <Button
          size="sm"
          onClick={() => setInput(dir === 'enc' ? '<div class="tip">5 > 3 && 2 < 4</div>' : '&lt;b&gt;加粗&lt;/b&gt; &amp;amp; &#28145;&#22323;')}
        >
          示例
        </Button>
      </Toolbar>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="输入" actions={<ClearButton onClick={() => setInput('')} />} bodyClassName="p-0">
          <TextArea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="min-h-[300px] rounded-none border-0"
            placeholder="在这里输入…"
          />
        </Panel>
        <Panel title="结果" actions={<CopyButton text={out} />} bodyClassName="p-0">
          <TextArea readOnly value={out} className="min-h-[300px] rounded-none border-0" />
        </Panel>
      </div>
    </ToolShell>
  )
}
