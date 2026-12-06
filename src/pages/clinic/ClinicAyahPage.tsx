import type { AyahResponse } from '../../lib/ayahResponse';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { AyahWorkspace, type AyahFileUpload } from '../../components/ayah/AyahWorkspace';
import { pinAyahThread } from '../../components/ayah/pinAyahThread';
import { ClinicAyahCommandBoard } from '../../components/clinic/ClinicAyahCommandBoard';
import { useAskAnixi } from '../../context/AskAnixiContext';
import { useAuth } from '../../hooks/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useAyahPracticeDrafts } from '../../hooks/useAyahPracticeDrafts';
import {
  applyClinicWelcomeWhenIdle,
  buildAyahClinicWelcomeMessage,
} from '../../lib/ayahClinicWelcome';
import {
  CLINIC_ADMIN_COMMANDS,
  commandNeedsPatient,
  type AyahCommand,
} from '../../lib/ayahCommands';
import { formatClockTime, getTimeGreeting } from '../../lib/greeting';
import {
  practiceMemberGreetingLabel,
  resolvePracticeMemberDisplayName,
} from '../../lib/practiceMemberDisplay';
import {
  loadClinicAyahChat,
  saveClinicAyahChat,
  type StoredAyahMessage,
} from '../../lib/ayahChatStorage';
import { formatAyahReply } from '../../lib/formatAyahReply';
import {
  formatAskAnixiError,
  streamAskAnixi,
  type AskAnixiContext,
} from '../../services/askAnixiService';
import {
  parsePatientBulkCsv,
  importPracticePatientsBulk,
} from '../../services/bulkPatientImportService';
import {
  parseDoctorBulkCsv,
  createPracticeInvitesBulk,
} from '../../services/bulkInviteService';
import {
  djangoApplyUnichart,
  djangoPreviewUnichart,
  type UnichartPreview,
} from '../../services/djangoApiService';
import { formatUnichartBatchApplySummary } from '../../lib/unichartBatchApplySummary';
import {
  formatUnichartImportJobSummary,
  pollUnichartImportJob,
  startUnichartPdfImport,
} from '../../lib/unichartPdfImportJob';
import {
  clinicImportAgentSuffix,
  clinicImportSessionFromRefs,
  mergeClinicImportSession,
  unichartAgentContextSuffix,
  wantsUnichartApply,
} from '../../lib/ayahUnichartContext';
import {
  formatUnichartBatchImportFailure,
  formatUnichartPreviewFailure,
  shouldUseUnichartBatchApply,
  userExpectsAttachedDocument,
} from '../../lib/unichartUploadIntent';
import {
  buildClinicOpsPracticeSnapshot,
  mergeCompanionRequestContext,
  resolveAyahThreadId,
  resolveClinicAnchors,
} from '../../lib/buildCompanionContext';
import {
  getPracticeDashboardStats,
  type PracticeDashboardStats,
} from '../../services/practiceDashboardService';

export default function ClinicAyahPage() {
  const { user, practiceSession } = useAuth();
  const { roles } = usePermissions();
  const { context, setContext, initialPrompt, autoSend, clearSessionPrompt } = useAskAnixi();

  const [messages, setMessages] = useState<StoredAyahMessage[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  // Read on first render, so a prompt handed over from another page is not blocked by a stale "not accepted".
  const [aiDisclaimerAccepted, setAIDisclaimerAccepted] = useState(
    () => localStorage.getItem('ayah_clinic_ai_disclaimer_accepted') === 'true',
  );
  const [showAIDisclaimer, setShowAIDisclaimer] = useState(() => !aiDisclaimerAccepted);
  const [pendingUnichart, setPendingUnichart] = useState<UnichartPreview | null>(null);
  const [chartSources, setChartSources] = useState<string[]>([]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastFileUploadRef = useRef<AyahFileUpload | null>(null);
  const lastRosterFileRef = useRef<File | null>(null);
  const lastImportJobIdRef = useRef<string | null>(null);
  const lastUnichartImportSummaryRef = useRef<string | null>(null);
  const lastUnichartBatchAppliedRef = useRef<number | null>(null);
  const lastUnichartBatchTotalRef = useRef<number | null>(null);
  const pendingUnichartRef = useRef<UnichartPreview | null>(null);
  const contextRef = useRef(context);
  contextRef.current = context;

  useEffect(() => {
    pendingUnichartRef.current = pendingUnichart;
  }, [pendingUnichart]);

  const [clinicStats, setClinicStats] = useState<PracticeDashboardStats | null>(null);

  const practiceTimezone =
    practiceSession?.practice?.timezone?.trim() || 'Africa/Johannesburg';

  const formatTime = useCallback(
    () => formatClockTime(new Date(), practiceTimezone),
    [practiceTimezone],
  );

  const practiceSnapshot = useMemo(
    () =>
      buildClinicOpsPracticeSnapshot({
        practiceId: practiceSession?.practice?.id,
        name: practiceSession?.practice?.name,
        timezone: practiceTimezone,
        stats: clinicStats,
      }),
    [
      practiceSession?.practice?.id,
      practiceSession?.practice?.name,
      practiceTimezone,
      clinicStats,
    ],
  );
  const practiceSnapshotRef = useRef(practiceSnapshot);
  practiceSnapshotRef.current = practiceSnapshot;

  useEffect(() => {
    const practiceId = practiceSession?.practice?.id;
    if (!practiceId) {
      setClinicStats(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const stats = await getPracticeDashboardStats(practiceId);
        if (!cancelled) setClinicStats(stats);
      } catch {
        if (!cancelled) setClinicStats(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [practiceSession?.practice?.id]);

  const memberDisplayName = resolvePracticeMemberDisplayName({
    userDisplayName: user?.displayName,
    memberDisplayName: practiceSession?.member?.displayName,
    memberEmail: practiceSession?.member?.email,
    userEmail: user?.email,
  });

  const practiceName =
    practiceSession?.practice?.tradingName?.trim() ||
    practiceSession?.practice?.name?.trim() ||
    undefined;

  const welcomeMessage = useMemo(
    () =>
      buildAyahClinicWelcomeMessage({
        displayName: memberDisplayName,
        practiceRoles: roles,
        practiceName,
        timeZone: practiceTimezone,
      }),
    [memberDisplayName, practiceName, practiceTimezone, roles],
  );

  const welcomeSyncKey = useMemo(
    () =>
      [
        memberDisplayName ?? '',
        practiceName ?? '',
        practiceTimezone,
        roles.join(','),
      ].join('\0'),
    [memberDisplayName, practiceName, practiceTimezone, roles],
  );

  const greetingName = practiceMemberGreetingLabel(memberDisplayName, roles);
  const greeting = getTimeGreeting(new Date(), practiceTimezone);

  useEffect(() => {
    if (!user?.id) {
      setMessages([]);
      setHydrated(false);
      return;
    }
    const loaded = loadClinicAyahChat(user.id);
    const welcome = buildAyahClinicWelcomeMessage({
      displayName: memberDisplayName,
      practiceRoles: roles,
      practiceName,
      timeZone: practiceTimezone,
    });
    setMessages(applyClinicWelcomeWhenIdle(loaded, welcome));
    setHydrated(true);
  }, [user?.id, welcomeSyncKey, memberDisplayName, practiceName, practiceTimezone, roles]);

  useEffect(() => {
    if (!user?.id || !hydrated) return;
    saveClinicAyahChat(user.id, messages);
  }, [messages, user?.id, hydrated]);

  useEffect(() => {
    const practiceId = practiceSession?.practice?.id;
    if (!practiceId || contextRef.current.practiceId === practiceId) return;
    const next = { ...contextRef.current, practiceId };
    setContext(next);
    contextRef.current = next;
  }, [practiceSession?.practice?.id, setContext]);

  useLayoutEffect(() => {
    const node = scrollRef.current;
    if (!node || !hydrated) return;
    const lastUser = [...messages].reverse().find((message) => message.role === 'user');
    const pin = () => pinAyahThread(node, streaming ? undefined : lastUser?.id);
    pin();
    const frame = requestAnimationFrame(pin);
    return () => cancelAnimationFrame(frame);
  }, [messages, streaming, hydrated]);

  const handleAcceptAIDisclaimer = () => {
    localStorage.setItem('ayah_clinic_ai_disclaimer_accepted', 'true');
    setAIDisclaimerAccepted(true);
    setShowAIDisclaimer(false);
  };

  const appendLocalExchange = useCallback(
    (exchange: {
      userContent?: string;
      assistantContent: string;
      hideUser?: boolean;
    }) => {
      const stamp = formatTime();
      setMessages((prev) => [
        ...prev,
        ...(exchange.hideUser || !exchange.userContent
          ? []
          : [
              {
                id: `${Date.now()}-u`,
                role: 'user' as const,
                content: exchange.userContent,
                time: stamp,
              },
            ]),
        {
          id: `${Date.now()}-a`,
          role: 'assistant',
          content: formatAyahReply(exchange.assistantContent),
          time: stamp,
        },
      ]);
      setInput('');
    },
    [formatTime],
  );

  // Actions Ayah drafted (move a visit, block time, invoices, team roles...) wait here for approval.
  const onDraftOutcome = useCallback(
    (text: string) =>
      setMessages((prev) => [
        ...prev,
        { id: `${Date.now()}-draft`, role: 'assistant', content: text, time: formatTime() },
      ]),
    [formatTime],
  );
  const { pendingDrafts, loadDrafts, resolveDraft } = useAyahPracticeDrafts(onDraftOutcome);

  const commitClinicImportSession = useCallback(
    (payload: {
      summary: string;
      jobId?: string | null;
      applied?: number;
      total?: number;
    }) => {
      lastUnichartImportSummaryRef.current = payload.summary;
      if (payload.jobId) {
        lastImportJobIdRef.current = payload.jobId;
      }
      if (payload.applied != null) {
        lastUnichartBatchAppliedRef.current = payload.applied;
      }
      if (payload.total != null) {
        lastUnichartBatchTotalRef.current = payload.total;
      }
      setContext(
        mergeClinicImportSession(
          contextRef.current,
          clinicImportSessionFromRefs({
            jobId: lastImportJobIdRef.current,
            summary: lastUnichartImportSummaryRef.current,
            applied: lastUnichartBatchAppliedRef.current,
            total: lastUnichartBatchTotalRef.current,
          }),
        ),
      );
    },
    [setContext],
  );

  const sendMessage = useCallback(
    async (
      text: string,
      options?: { hideUser?: boolean; context?: AskAnixiContext; displayText?: string },
    ) => {
      const trimmed = text.trim();
      if (!trimmed || streaming || !user) return;

      if (!aiDisclaimerAccepted) {
        setShowAIDisclaimer(true);
        return;
      }

      const preview = pendingUnichartRef.current;
      const sessionFields = clinicImportSessionFromRefs({
        jobId: lastImportJobIdRef.current,
        summary: lastUnichartImportSummaryRef.current,
        applied: lastUnichartBatchAppliedRef.current,
        total: lastUnichartBatchTotalRef.current,
      });
      const nextContext = mergeClinicImportSession(
        { ...contextRef.current, ...(options?.context ?? {}) },
        sessionFields,
      );
      const agentText = `${trimmed}${unichartAgentContextSuffix(preview)}${clinicImportAgentSuffix(nextContext)}`;
      const anchors = resolveClinicAnchors(practiceTimezone);
      const requestContext = mergeCompanionRequestContext(nextContext, {
        practiceId:
          nextContext.practiceId ||
          (practiceSnapshotRef.current.practiceId as string | undefined),
        practiceSnapshot: practiceSnapshotRef.current,
        unichartPreview: preview,
        clientSurface: 'clinic-ayah',
        ...anchors,
      });

      const assistantId = `${Date.now()}-a`;
      setMessages((prev) => [
        ...prev,
        ...(options?.hideUser
          ? []
          : [
              {
                id: `${Date.now()}-u`,
                role: 'user' as const,
                content: options?.displayText?.trim() || trimmed,
                time: formatTime(),
              },
            ]),
        { id: assistantId, role: 'assistant', content: '', time: formatTime() },
      ]);
      setInput('');
      setStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;
      let accumulated = '';
      let card: AyahResponse | null = null;
      setChartSources([]);

      try {
        await streamAskAnixi({
          agentId: 'clinic-admin',
          message: agentText,
          context: requestContext,
          threadId: resolveAyahThreadId({
            surface: 'clinic-ayah',
            userId: user.id,
            patientId: requestContext.patientId,
          }),
          signal: controller.signal,
          onChunk: (chunk: string) => {
            accumulated += chunk;
            const visible = formatAyahReply(accumulated);
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: visible } : m)),
            );
          },
          onResponse: (response) => {
            card = response;
          },
          onSources: setChartSources,
        });

        const visible = formatAyahReply(accumulated);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  // A structured answer replaces the words Ayah said while looking.
                  response: card,
                  content: card
                    ? visible
                    : visible.trim() ||
                      'I finished looking, but had nothing to add. Try a quick action or ask again.',
                }
              : m,
          ),
        );
      } catch (err) {
        const msg = formatAskAnixiError(err);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, content: formatAyahReply(msg) } : m,
          ),
        );
      } finally {
        setStreaming(false);
        abortRef.current = null;
        void loadDrafts();
      }
    },
    [streaming, user, aiDisclaimerAccepted, practiceTimezone, formatTime, loadDrafts],
  );

  // "Ask Ayah how to..." from elsewhere in the clinic portal arrives here with its prompt.
  useEffect(() => {
    if (!autoSend || !initialPrompt || !user || !hydrated || !aiDisclaimerAccepted || streaming) return;
    void sendMessage(initialPrompt);
    clearSessionPrompt();
  }, [autoSend, initialPrompt, user, hydrated, aiDisclaimerAccepted, streaming, sendMessage, clearSessionPrompt]);

  const runCommand = useCallback(
    (command: AyahCommand) => {
      if (commandNeedsPatient(command, contextRef.current)) {
        void sendMessage(
          `${command.prompt} No patient is in context. Tell me which patient if you need chart-specific help.`,
          { displayText: command.label },
        );
        return;
      }
      void sendMessage(command.prompt, { displayText: command.label });
    },
    [sendMessage],
  );

  const handleFileUpload = useCallback((upload: AyahFileUpload) => {
    lastFileUploadRef.current = upload;
    if (upload.type === 'chart_pdf') {
      lastRosterFileRef.current = upload.file;
    }
  }, []);

  const onConfirmUnichart = useCallback(async () => {
    const preview = pendingUnichartRef.current;
    if (!preview?.previewId) return;
    try {
      const result = await djangoApplyUnichart(preview.previewId);
      const filled = (result.filled ?? []).join(', ') || 'nothing new';
      appendLocalExchange({
        assistantContent:
          result.status === 'already_applied'
            ? 'This chart was already applied.'
            : `Chart import applied. Updated: ${filled}.`,
        hideUser: true,
      });
      setPendingUnichart(null);
    } catch (err) {
      appendLocalExchange({
        assistantContent: `❌ Could not apply chart: ${err instanceof Error ? err.message : 'Unknown error'}`,
        hideUser: true,
      });
    }
  }, [appendLocalExchange]);

  const handleSendWithFile = useCallback(
    async (text: string) => {
      const upload = lastFileUploadRef.current;
      lastFileUploadRef.current = null;

      if (!upload) {
        if (
          pendingUnichartRef.current?.previewId &&
          pendingUnichartRef.current.status === 'matched' &&
          wantsUnichartApply(text)
        ) {
          void onConfirmUnichart();
          return;
        }
        if (userExpectsAttachedDocument(text) && lastUnichartImportSummaryRef.current) {
          void sendMessage(text);
          return;
        }
        const practiceIdForRetry = String(
          contextRef.current.practiceId ||
            practiceSnapshotRef.current.practiceId ||
            practiceSession?.practice?.id ||
            '',
        );
        if (
          user &&
          practiceIdForRetry &&
          lastRosterFileRef.current &&
          (shouldUseUnichartBatchApply(
            lastRosterFileRef.current.name,
            text,
            lastRosterFileRef.current.size,
          ) ||
            userExpectsAttachedDocument(text))
        ) {
          const file = lastRosterFileRef.current;
          void (async () => {
            const userLabel = text.trim()
              ? `${text.trim()}\n📎 ${file.name}`
              : `📎 ${file.name}`;
            const assistantId = `${Date.now()}-a`;
            setMessages((prev) => [
              ...prev,
              {
                id: `${Date.now()}-u`,
                role: 'user',
                content: userLabel,
                time: formatTime(),
              },
              {
                id: assistantId,
                role: 'assistant',
                content: formatAyahReply(
                  `Reading **${file.name}** and backfilling matched patient records…`,
                ),
                time: formatTime(),
              },
            ]);
            try {
              const started = await startUnichartPdfImport(file, practiceIdForRetry);
              let reply: string;
              let applied = 0;
              let totalCharts = 0;
              if (started.async && started.jobId) {
                lastImportJobIdRef.current = started.jobId;
                const job = await pollUnichartImportJob(started.jobId, (progress) => {
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === assistantId
                        ? {
                            ...m,
                            content: formatAyahReply(
                              progress.totalRows > 0
                                ? `UniCharts import **${file.name}**… ${progress.processedRows}/${progress.totalRows} charts (${progress.importedCount} updated or created).`
                                : `Extracting text from **${file.name}**…`,
                            ),
                          }
                        : m,
                    ),
                  );
                });
                reply = formatUnichartImportJobSummary(job, file.name);
                applied = job.importedCount;
                totalCharts = job.processedRows;
              } else if (started.summary) {
                reply = formatUnichartBatchApplySummary(started.summary, file.name);
                applied =
                  (started.summary.applied ?? 0) + (started.summary.created ?? 0);
                totalCharts = started.summary.totalCharts;
              } else {
                reply = 'UniCharts import finished.';
              }
              commitClinicImportSession({
                summary: reply,
                jobId: lastImportJobIdRef.current,
                applied,
                total: totalCharts,
              });
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: formatAyahReply(reply) } : m,
                ),
              );
            } catch (err) {
              const detail = err instanceof Error ? err.message : 'Unknown error';
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        content: formatAyahReply(formatUnichartBatchImportFailure(detail)),
                      }
                    : m,
                ),
              );
            }
          })();
          return;
        }
        void sendMessage(text);
        return;
      }

      if (!user) {
        void sendMessage(text || 'File uploaded but session expired.');
        return;
      }

      const practiceId = String(
        contextRef.current.practiceId ||
          practiceSnapshotRef.current.practiceId ||
          practiceSession?.practice?.id ||
          '',
      );

      if (upload.type === 'chart_pdf') {
        if (shouldUseUnichartBatchApply(upload.file.name, text, upload.file.size)) {
          const file = upload.file;
          if (!practiceId) {
            appendLocalExchange({
              assistantContent:
                '❌ No clinic is selected. Open Ayah from your practice dashboard and try again.',
              hideUser: true,
            });
            return;
          }
          const userLabel = text.trim()
            ? `${text.trim()}\n📎 ${file.name}`
            : `📎 ${file.name}`;
          const assistantId = `${Date.now()}-a`;
          setMessages((prev) => [
            ...prev,
            {
              id: `${Date.now()}-u`,
              role: 'user',
              content: userLabel,
              time: formatTime(),
            },
            {
              id: assistantId,
              role: 'assistant',
              content: formatAyahReply(
                `Reading **${file.name}** and backfilling matched patient records…`,
              ),
              time: formatTime(),
            },
          ]);
          setInput('');

          try {
            const started = await startUnichartPdfImport(file, practiceId);
            let reply: string;
            let applied = 0;
            let totalCharts = 0;
            if (started.async && started.jobId) {
              lastImportJobIdRef.current = started.jobId;
              const job = await pollUnichartImportJob(started.jobId, (progress) => {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? {
                          ...m,
                          content: formatAyahReply(
                            progress.totalRows > 0
                              ? `UniCharts import **${file.name}**… ${progress.processedRows}/${progress.totalRows} charts (${progress.importedCount} updated or created).`
                              : `Extracting text from **${file.name}**…`,
                          ),
                        }
                      : m,
                  ),
                );
              });
              reply = formatUnichartImportJobSummary(job, file.name);
              applied = job.importedCount;
              totalCharts = job.processedRows;
            } else if (started.summary) {
              reply = formatUnichartBatchApplySummary(started.summary, file.name);
              applied = (started.summary.applied ?? 0) + (started.summary.created ?? 0);
              totalCharts = started.summary.totalCharts;
            } else {
              reply = 'UniCharts import finished.';
            }
            setPendingUnichart(null);
            commitClinicImportSession({
              summary: reply,
              jobId: lastImportJobIdRef.current,
              applied,
              total: totalCharts,
            });
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: formatAyahReply(reply) } : m,
              ),
            );
          } catch (err) {
            const detail = err instanceof Error ? err.message : 'Unknown error';
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: formatAyahReply(formatUnichartBatchImportFailure(detail)),
                    }
                  : m,
              ),
            );
          }
          return;
        }

        const userLabel = text.trim()
          ? `${text.trim()}\n📎 ${upload.file.name}`
          : `📎 ${upload.file.name}`;
        const assistantId = `${Date.now()}-a`;
        setMessages((prev) => [
          ...prev,
          {
            id: `${Date.now()}-u`,
            role: 'user',
            content: userLabel,
            time: formatTime(),
          },
          {
            id: assistantId,
            role: 'assistant',
            content: formatAyahReply(`Reading UniCharts PDF **${upload.file.name}**…`),
            time: formatTime(),
          },
        ]);
        setInput('');

        try {
          const preview = await djangoPreviewUnichart(upload.file, {
            practiceId:
              (practiceSnapshotRef.current.practiceId as string | undefined) ||
              practiceSession?.practice?.id,
            client: 'doctor-web',
          });
          setPendingUnichart(preview.status === 'matched' ? preview : null);
          let reply: string;
          if (preview.status === 'matched' && preview.patient) {
            const fields =
              preview.fills.length > 0
                ? preview.fills.join(', ')
                : 'no empty fields to fill';
            reply = `**${preview.patient.displayName}** matched from this chart. I can fill empty fields only: ${fields}.\n\nUse **Confirm chart import** below to apply, or ask me anything about this preview.`;
          } else if (preview.status === 'already_applied') {
            reply = 'This chart was already applied to the patient record.';
          } else {
            reply =
              'I could not match this PDF to a patient on your roster. Check the chart belongs to someone in this clinic, then try again.';
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: formatAyahReply(reply) } : m,
            ),
          );
        } catch (err) {
          const detail = err instanceof Error ? err.message : 'Unknown error';
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: formatAyahReply(formatUnichartPreviewFailure(detail)),
                  }
                : m,
            ),
          );
        }
        return;
      }

      if (upload.type === 'patient_csv') {
        const parsed = parsePatientBulkCsv(upload.content);
        if (parsed.rows.length === 0) {
          void sendMessage(
            text ||
              `I tried to parse "${upload.file.name}" but found no valid patient rows. ${parsed.issues.map((i) => `Line ${i.line}: ${i.message}`).join('; ')}`,
          );
          return;
        }

        void sendMessage(
          `Importing ${parsed.rows.length} patients from "${upload.file.name}"…`,
          { displayText: `📎 ${upload.file.name}, ${parsed.rows.length} patients` },
        );

        try {
          const results = await importPracticePatientsBulk({
            doctorId: user.id,
            practiceId,
            rows: parsed.rows,
            sendAppInvites: true,
          });
          const imported = results.filter((r) => r.success).length;
          const failed = results.filter((r) => !r.success);
          let reply = `✅ **${imported} patient${imported !== 1 ? 's' : ''} imported** from ${upload.file.name}.`;
          if (failed.length) {
            reply += `\n❌ ${failed.length} failed: ${failed.slice(0, 3).map((f) => `${f.displayName}: ${f.error}`).join('; ')}`;
          }
          void sendMessage(reply, { hideUser: true });
        } catch (err) {
          void sendMessage(
            `❌ Import failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
            { hideUser: true },
          );
        }
        return;
      }

      if (upload.type === 'staff_csv') {
        const parsed = parseDoctorBulkCsv(upload.content);
        if (parsed.rows.length === 0) {
          void sendMessage(
            text ||
              `I tried to parse "${upload.file.name}" but found no valid staff rows. ${parsed.issues.map((i) => `Line ${i.line}: ${i.message}`).join('; ')}`,
          );
          return;
        }

        void sendMessage(
          `Sending invites to ${parsed.rows.length} staff from "${upload.file.name}"…`,
          { displayText: `📎 ${upload.file.name}, ${parsed.rows.length} staff` },
        );

        try {
          const practiceName = String(practiceSnapshotRef.current.name ?? '');
          const results = await createPracticeInvitesBulk(
            {
              practiceId,
              practiceName,
              invitedBy: user.id,
              invitedByName: user.displayName || 'Clinic admin',
            },
            parsed.rows,
          );
          const sent = results.filter((r) => r.success).length;
          const failed = results.filter((r) => !r.success);
          let reply = `✅ **${sent} invitation${sent !== 1 ? 's' : ''} sent** from ${upload.file.name}.`;
          if (failed.length) {
            reply += `\n❌ ${failed.length} failed: ${failed.slice(0, 3).map((f) => `${f.email}: ${f.error}`).join('; ')}`;
          }
          void sendMessage(reply, { hideUser: true });
        } catch (err) {
          void sendMessage(
            `❌ Staff import failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
            { hideUser: true },
          );
        }
        return;
      }

      void sendMessage(
        text ||
          `I uploaded "${upload.file.name}". Attach a UniCharts PDF, patient roster CSV, or staff CSV, or tell me what you need.`,
        { displayText: `📎 ${upload.file.name}` },
      );
    },
    [
      user,
      sendMessage,
      onConfirmUnichart,
      commitClinicImportSession,
      practiceSession?.practice?.id,
      appendLocalExchange,
      formatTime,
    ],
  );

  const resetToWelcome = useCallback(() => {
    setMessages([welcomeMessage]);
    setPendingUnichart(null);
  }, [welcomeMessage]);

  const setupCommand = CLINIC_ADMIN_COMMANDS.find((c) => c.id === 'practice-setup');
  const rosterCommand = CLINIC_ADMIN_COMMANDS.find((c) => c.id === 'panel');

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {showAIDisclaimer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="relative mx-4 max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start gap-3">
              <div className="rounded-full bg-amber-100 p-2">
                <AlertCircle className="h-6 w-6 text-amber-600" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-gray-900">AI Companion Disclaimer</h3>
                <button
                  type="button"
                  onClick={() => setShowAIDisclaimer(false)}
                  className="absolute right-4 top-4 text-gray-400 hover:text-gray-600"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="mb-6 space-y-3 text-sm text-gray-600">
              <p>
                <strong>Ayah</strong> helps with clinic operations and chart imports. Clinical
                decisions stay with your licensed clinicians.
              </p>
              <ul className="list-disc space-y-2 pl-5">
                <li>Verify AI suggestions before acting on patient data</li>
                <li>Chart import fills empty fields only after you confirm</li>
                <li>Interactions may be logged for safety and quality</li>
              </ul>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleAcceptAIDisclaimer}
                className="flex-1 rounded-lg bg-anixi-green px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
              >
                I Understand and Accept
              </button>
              <button
                type="button"
                onClick={() => setShowAIDisclaimer(false)}
                className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 py-3 sm:px-6 sm:py-4 lg:px-8">
        <div className="clinic-panel flex min-h-0 flex-1 flex-col overflow-hidden shadow-[0_8px_40px_rgba(28,39,49,0.06)] lg:flex-row">
          <ClinicAyahCommandBoard
            greeting={greeting}
            greetingName={greetingName}
            practiceId={practiceSession?.practice?.id}
            onAskSetup={() => setupCommand && runCommand(setupCommand)}
            onAskRoster={() => rosterCommand && runCommand(rosterCommand)}
          />

          <div className="clinic-ayah-chat-pane flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <div className="shrink-0 border-b border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-3 lg:hidden">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#65758b]">
                {greeting}, {greetingName}
              </p>
              <div className="mt-2 flex gap-2 overflow-x-auto">
                <span className="rounded-full bg-[#eef4f1] px-3 py-1 text-xs font-medium text-[#427160]">
                  {clinicStats?.appointmentsToday ?? 0} today
                </span>
                <span className="rounded-full bg-[#eef4f1] px-3 py-1 text-xs font-medium text-[#427160]">
                  {clinicStats?.pendingAppointments ?? 0} to confirm
                </span>
                {(clinicStats?.pendingInvites ?? 0) > 0 ? (
                  <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                    {clinicStats?.pendingInvites} invites
                  </span>
                ) : null}
              </div>
            </div>

            <AyahWorkspace
              commandScope="clinic"
              conversationTitle={practiceName ?? 'Your practice'}
              context={context}
              messages={messages}
              streaming={streaming}
              hydrated={hydrated}
              input={input}
              onInputChange={setInput}
              onSend={(text) => void handleSendWithFile(text)}
              onCommand={runCommand}
              onClearPatient={() =>
                setContext({ ...contextRef.current, patientId: undefined, patientName: undefined })
              }
              onNewConversation={resetToWelcome}
              onFileUpload={handleFileUpload}
              scrollRef={scrollRef}
              pendingUnichart={pendingUnichart}
              onConfirmUnichart={() => void onConfirmUnichart()}
              onDismissUnichart={() => setPendingUnichart(null)}
              pendingDrafts={pendingDrafts}
              onResolveDraft={resolveDraft}
              chartSources={chartSources}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
