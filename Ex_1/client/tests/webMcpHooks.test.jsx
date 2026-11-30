// client/tests/webMcpHooks.test.jsx
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { useEvidenceMcp } from '../src/hooks/useEvidenceMcp.js';
import { useWebMcpChatTools } from '../src/hooks/useWebMcpChatTools.js';

function McpHarness({ clips, onSend }) {
  useEvidenceMcp(clips);
  useWebMcpChatTools(onSend);
  return <output>MCP Active</output>;
}

describe('WebMCP agentic hooks & human-in-the-loop consent', () => {
  const originalModelContext = navigator.modelContext;

  afterEach(() => {
    if (originalModelContext === undefined) {
      delete navigator.modelContext;
    } else {
      Object.defineProperty(navigator, 'modelContext', {
        value: originalModelContext,
        configurable: true
      });
    }
  });

  it('registers tools on mount, enforces requestUserInteraction on mutation, and unregisters on unmount', async () => {
    const registered = new Map();
    const registerTool = vi.fn((tool) => registered.set(tool.name, tool));
    const unregisterTool = vi.fn((name) => registered.delete(name));

    Object.defineProperty(navigator, 'modelContext', {
      value: { registerTool, unregisterTool },
      configurable: true
    });

    const onSend = vi.fn().mockResolvedValue({ ok: true });
    const clips = [{ _id: '1', playerTag: 'Himass' }, { _id: '2', playerTag: 'TanVuu' }];

    const { unmount } = render(<McpHarness clips={clips} onSend={onSend} />);

    expect(registerTool).toHaveBeenCalledTimes(2);
    expect(registered.has('searchEvidenceClips')).toBe(true);
    expect(registered.has('sendSupportMessage')).toBe(true);

    // Read-only tool runs autonomously
    const found = await registered.get('searchEvidenceClips').execute({ player: 'himass' });
    expect(found).toHaveLength(1);
    expect(found[0]._id).toBe('1');

    // Mutating tool rejected when human denies consent
    await expect(
      registered.get('sendSupportMessage').execute(
        { roomId: 'appeal-hub', messageContent: 'Support' },
        { requestUserInteraction: vi.fn().mockResolvedValue(false) }
      )
    ).rejects.toThrow('Action canceled by user');
    expect(onSend).not.toHaveBeenCalled();

    // Mutating tool succeeds when human approves consent
    await registered.get('sendSupportMessage').execute(
      { roomId: 'appeal-hub', messageContent: 'Support' },
      { requestUserInteraction: vi.fn().mockResolvedValue(true) }
    );
    expect(onSend).toHaveBeenCalledTimes(1);

    unmount();
    expect(unregisterTool).toHaveBeenCalledWith('searchEvidenceClips');
    expect(unregisterTool).toHaveBeenCalledWith('sendSupportMessage');
  });
});
