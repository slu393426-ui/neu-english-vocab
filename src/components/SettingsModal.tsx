import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Monitor,
  Moon,
  RotateCcw,
  Smartphone,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { TEXTBOOK_META } from '../data/vocab/units';
import { VOCAB_AUDIT } from '../data/vocab';

interface Props {
  open: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<Props> = ({ open, onClose }) => {
  const { state, updateSettings, exportData, importData, resetAllData, showToast } = useAppState();
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  if (!open) return null;

  const handleExport = () => {
    const json = exportData();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `neu-vocab-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出 JSON 备份文件');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const text = await file.text();
    const res = importData(text);
    if (!res.ok) {
      setImportError(res.error ?? '导入失败');
    }
    e.target.value = '';
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet stack-md" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <div>
            <h2 className="section-title" style={{ fontSize: 18 }}>
              设置与数据备份
            </h2>
            <p className="page-subtitle">所有学习进度仅保存在本机浏览器，建议定期导出备份</p>
          </div>
          <button className="btn-icon" onClick={onClose} aria-label="关闭设置">
            <X size={18} />
          </button>
        </div>

        {/* Appearance */}
        <div className="stack-sm">
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>外观模式</div>
          <div className="grid-3">
            {(
              [
                { value: 'light', label: '浅色', icon: Sun },
                { value: 'dark', label: '深色', icon: Moon },
                { value: 'system', label: '跟随系统', icon: Monitor },
              ] as const
            ).map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                className={`btn btn-sm ${state.settings.theme === value ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => updateSettings({ theme: value })}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Pronunciation & Study Defaults */}
        <div className="stack-sm">
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>发音与复习偏好</div>
          <div className="grid-2">
            <button
              className={`btn btn-sm ${state.settings.accent === 'us' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => updateSettings({ accent: 'us' })}
            >
              美式发音优先 (US)
            </button>
            <button
              className={`btn btn-sm ${state.settings.accent === 'uk' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => updateSettings({ accent: 'uk' })}
            >
              英式发音优先 (UK)
            </button>
          </div>

          <div className="row-between card" style={{ padding: '12px 14px' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>考试日期</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>用于动态压缩考前间隔复习周期</div>
            </div>
            <input
              type="date"
              className="text-input"
              style={{ width: 'auto', minHeight: 38, padding: '6px 10px', fontSize: 14 }}
              value={state.settings.examDate}
              onChange={(e) => {
                if (e.target.value) updateSettings({ examDate: e.target.value });
              }}
            />
          </div>

          <div className="row-between card" style={{ padding: '12px 14px' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>词表来源筛选</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                默认覆盖教材 Reading + Listening 全部词条
              </div>
            </div>
            <select
              className="text-input"
              style={{ width: 'auto', minHeight: 38, padding: '6px 10px', fontSize: 13 }}
              value={state.settings.glossaryFilter}
              onChange={(e) =>
                updateSettings({
                  glossaryFilter: e.target.value as 'all' | 'reading' | 'listening',
                })
              }
            >
              <option value="all">全部词表</option>
              <option value="reading">仅 Reading</option>
              <option value="listening">仅 Listening</option>
            </select>
          </div>
        </div>

        {/* Backup & Restore */}
        <div className="stack-sm">
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>
            JSON 数据备份与恢复
          </div>
          <div className="grid-2">
            <button className="btn btn-soft" onClick={handleExport}>
              <Download size={16} />
              导出备份 JSON
            </button>
            <button className="btn btn-secondary" onClick={() => fileRef.current?.click()}>
              <Upload size={16} />
              导入恢复记录
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={handleImportFile}
            />
          </div>
          {importError && (
            <div style={{ color: 'var(--rose)', fontSize: 13, fontWeight: 600 }}>{importError}</div>
          )}
        </div>

        {/* Textbook Audit Box */}
        <div className="card" style={{ background: 'var(--bg-surface-alt)', padding: 14 }}>
          <div className="row-between" style={{ marginBottom: 6 }}>
            <span style={{ fontWeight: 700, fontSize: 13 }}>教材词库核验信息</span>
            <span className="pill pill-emerald">
              <CheckCircle2 size={12} /> 严格教材范围
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
            <div>来源：{TEXTBOOK_META.title}（Unit 1–10）</div>
            <div>
              去重必考词条：<strong className="tabular">{VOCAB_AUDIT.totalUniqueEntries}</strong> 条（原书 Reading{' '}
              <span className="tabular">{VOCAB_AUDIT.readingRawItems}</span> 条 + Listening{' '}
              <span className="tabular">{VOCAB_AUDIT.listeningRawItems}</span> 条，已排除 Proper Names）
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              {Object.entries(VOCAB_AUDIT.unitCounts).map(([u, info]) => (
                <span key={u} className="pill pill-neutral tabular" style={{ fontSize: 10.5 }}>
                  U{u}: {info.unique}词
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* iPhone PWA Tip */}
        <div className="card" style={{ padding: 14 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <Smartphone size={18} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              <strong style={{ color: 'var(--text-primary)' }}>添加到 iPhone 主屏幕：</strong>
              用 Safari 打开本页后，点击底部分享图标 → 选择「添加到主屏幕」，即可像原生 App 一样全屏离线复习。
            </div>
          </div>
        </div>

        {/* Danger Zone */}
        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
          {!confirmReset ? (
            <button
              className="btn btn-danger btn-sm"
              style={{ width: '100%' }}
              onClick={() => setConfirmReset(true)}
            >
              <RotateCcw size={14} />
              清空本地所有学习记录
            </button>
          ) : (
            <div className="stack-sm">
              <div style={{ fontSize: 13, color: 'var(--rose)', fontWeight: 600 }}>
                确认清空吗？建议先点击上方「导出备份 JSON」。此操作不可撤销。
              </div>
              <div className="grid-2">
                <button className="btn btn-secondary btn-sm" onClick={() => setConfirmReset(false)}>
                  取消
                </button>
                <button
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    resetAllData();
                    setConfirmReset(false);
                  }}
                >
                  确认清空
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
