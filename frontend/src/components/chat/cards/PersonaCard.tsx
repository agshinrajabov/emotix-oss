'use client';

import React, { useState } from 'react';
import { ResultCardShell, useCardEdit } from './ResultCardShell';

interface Persona {
  name: string;
  bio?: string;
  role: string;
  age?: string;
  goals: string[];
  painPoints: string[];
  quote?: string;
}

interface PersonaCardData {
  summary: string;
  personas: Persona[];
  agentName: string;
  agentRole: string;
}

interface PersonaCardProps {
  messageId: string;
  sessionId: string;
  data: PersonaCardData;
  status?: 'streaming' | 'complete' | 'error' | null;
  agentColor?: string;
  agentId?: string | null;
  onAgentMention?: (agentName: string, agentId: string) => void;
}

function PersonaCardInner({
  messageId,
  sessionId,
  data,
  status,
  agentColor,
  agentId,
  onAgentMention,
}: PersonaCardProps) {
  return (
    <ResultCardShell
      messageId={messageId}
      sessionId={sessionId}
      agentName={data.agentName}
      agentRole={data.agentRole}
      agentColor={agentColor}
      agentId={agentId}
      cardType="persona_profile"
      status={status}
      editable={true}
      exportable={true}
      onAgentMention={onAgentMention}
    >
      <PersonaCardBody data={data} />
    </ResultCardShell>
  );
}

function PersonaCardBody({ data }: { data: PersonaCardData }) {
  const { isEditing, onFieldChange } = useCardEdit();
  const [localData, setLocalData] = useState(data);

  const personas = Array.isArray(localData.personas) ? localData.personas : [];

  const updateField = (field: string, value: unknown) => {
    const updated = { ...localData, [field]: value };
    setLocalData(updated);
    onFieldChange({ [field]: value });
  };

  const updatePersona = (idx: number, field: string, value: unknown) => {
    const updated = [...personas];
    updated[idx] = { ...updated[idx], [field]: value };
    setLocalData({ ...localData, personas: updated });
    onFieldChange({ personas: updated });
  };

  const updatePersonaListItem = (
    personaIdx: number,
    listField: 'goals' | 'painPoints',
    itemIdx: number,
    value: string
  ) => {
    const updated = [...personas];
    const list = [...(Array.isArray(updated[personaIdx][listField]) ? updated[personaIdx][listField] : [])];
    list[itemIdx] = value;
    updated[personaIdx] = { ...updated[personaIdx], [listField]: list };
    setLocalData({ ...localData, personas: updated });
    onFieldChange({ personas: updated });
  };

  return (
    <>
      {isEditing ? (
        <textarea
          value={localData.summary}
          onChange={(e) => updateField('summary', e.target.value)}
          style={editableTextareaStyle}
          rows={2}
        />
      ) : (
        <p style={{ fontSize: 13, color: 'var(--stone)', marginBottom: 12, lineHeight: 1.5 }}>
          {localData.summary}
        </p>
      )}

      {/* Empty state */}
      {personas.length === 0 && !isEditing && (
        <div
          style={{
            padding: '20px 16px',
            textAlign: 'center',
            color: 'var(--stone)',
            fontSize: 12,
            fontStyle: 'italic',
            backgroundColor: 'rgba(0,0,0,0.02)',
            borderRadius: 8,
            border: '1px dashed var(--whisper)',
          }}
        >
          No personas generated.
        </div>
      )}

      {/* Persona cards */}
      <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
        {personas.map((persona, pIdx) => {
          const goals = Array.isArray(persona.goals) ? persona.goals : [];
          const painPoints = Array.isArray(persona.painPoints) ? persona.painPoints : [];
          const topGoal = goals[0] ?? null;
          const topPain = painPoints[0] ?? null;
          const remainingGoals = goals.slice(1);
          const remainingPainPoints = painPoints.slice(1);

          return (
            <div
              key={pIdx}
              style={{
                minWidth: 220,
                maxWidth: 260,
                border: '1px solid var(--whisper)',
                borderRadius: 10,
                padding: '12px 14px',
                flexShrink: 0,
                backgroundColor: 'var(--paper)',
              }}
            >
              {/* Persona name header */}
              <div style={{ marginBottom: 10 }}>
                {isEditing ? (
                  <input
                    value={persona.name}
                    onChange={(e) => updatePersona(pIdx, 'name', e.target.value)}
                    style={editableInputStyle}
                  />
                ) : (
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
                    {persona.name}
                  </div>
                )}
              </div>

              {/* Labeled data grid */}
              {isEditing ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                  <input
                    value={persona.age ?? ''}
                    onChange={(e) => updatePersona(pIdx, 'age', e.target.value)}
                    placeholder="Age"
                    style={{ ...editableInputStyle, fontSize: 11, fontWeight: 400 }}
                  />
                  <input
                    value={persona.role}
                    onChange={(e) => updatePersona(pIdx, 'role', e.target.value)}
                    placeholder="Role"
                    style={{ ...editableInputStyle, fontSize: 11, fontWeight: 400, color: 'var(--ink)' }}
                  />
                  <input
                    value={topGoal ?? ''}
                    onChange={(e) => updatePersonaListItem(pIdx, 'goals', 0, e.target.value)}
                    placeholder="Top Goal"
                    style={{ ...editableInputStyle, fontSize: 11, fontWeight: 400 }}
                  />
                  <input
                    value={topPain ?? ''}
                    onChange={(e) => updatePersonaListItem(pIdx, 'painPoints', 0, e.target.value)}
                    placeholder="Top Pain"
                    style={{ ...editableInputStyle, fontSize: 11, fontWeight: 400 }}
                  />
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
                  {persona.age && (
                    <DataField label="Age" value={persona.age} />
                  )}
                  <DataField label="Role" value={persona.role} />
                  {topGoal && (
                    <DataField label="Top Goal" value={topGoal} />
                  )}
                  {topPain && (
                    <DataField label="Top Pain" value={topPain} />
                  )}
                </div>
              )}

              {/* Bio — single-line truncated */}
              {persona.bio && !isEditing && (
                <p style={{
                  fontSize: 11,
                  color: 'var(--stone)',
                  marginBottom: 8,
                  lineHeight: 1.4,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}>
                  {persona.bio}
                </p>
              )}
              {isEditing && (
                <textarea
                  value={persona.bio ?? ''}
                  onChange={(e) => updatePersona(pIdx, 'bio', e.target.value)}
                  placeholder="Bio (1 line summary)"
                  style={{ ...editableTextareaStyle, fontSize: 11, marginBottom: 8, marginTop: 0 }}
                  rows={2}
                />
              )}

              {/* Remaining goals */}
              {remainingGoals.length > 0 && (
                <div style={{ marginBottom: 6 }}>
                  <div style={{ fontSize: 11, color: '#939395', marginBottom: 3, fontWeight: 500 }}>Goals</div>
                  {remainingGoals.map((g, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 5, marginBottom: 2 }}>
                      <div style={bulletDotStyle('var(--success)')} />
                      {isEditing ? (
                        <input
                          value={g}
                          onChange={(e) => updatePersonaListItem(pIdx, 'goals', i + 1, e.target.value)}
                          style={{ ...editableInputStyle, fontSize: 11, fontWeight: 400, flex: 1 }}
                        />
                      ) : (
                        <span style={{ fontSize: 12, color: 'var(--ink)', lineHeight: 1.4 }}>{g}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Remaining pain points */}
              {remainingPainPoints.length > 0 && (
                <div style={{ marginBottom: 6 }}>
                  <div style={{ fontSize: 11, color: '#939395', marginBottom: 3, fontWeight: 500 }}>Pain Points</div>
                  {remainingPainPoints.map((p, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 5, marginBottom: 2 }}>
                      <div style={bulletDotStyle('var(--error)')} />
                      {isEditing ? (
                        <input
                          value={p}
                          onChange={(e) => updatePersonaListItem(pIdx, 'painPoints', i + 1, e.target.value)}
                          style={{ ...editableInputStyle, fontSize: 11, fontWeight: 400, flex: 1 }}
                        />
                      ) : (
                        <span style={{ fontSize: 12, color: 'var(--ink)', lineHeight: 1.4 }}>{p}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Quote callout */}
              {persona.quote && !isEditing && (
                <div style={{
                  fontSize: 11,
                  color: 'var(--stone)',
                  marginTop: 8,
                  fontStyle: 'italic',
                  lineHeight: 1.4,
                  backgroundColor: 'rgba(0, 0, 0, 0.02)',
                  borderRadius: 6,
                  padding: '6px 10px',
                }}>
                  &ldquo;{persona.quote}&rdquo;
                </div>
              )}
              {isEditing && (
                <textarea
                  value={persona.quote ?? ''}
                  onChange={(e) => updatePersona(pIdx, 'quote', e.target.value)}
                  placeholder="Quote"
                  style={{ ...editableTextareaStyle, fontSize: 11, marginTop: 8, marginBottom: 0 }}
                  rows={2}
                />
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

/** Compact labeled data field: gray label above, value below */
function DataField({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ fontSize: 11, color: '#939395', lineHeight: 1, fontWeight: 500 }}>{label}</span>
      <span style={{ fontSize: 13, color: '#0f1013', lineHeight: 1.3 }}>{value}</span>
    </div>
  );
}

function bulletDotStyle(color: string): React.CSSProperties {
  return {
    width: 5,
    height: 5,
    borderRadius: '50%',
    backgroundColor: color,
    flexShrink: 0,
    marginTop: 5,
  };
}

const editableInputStyle: React.CSSProperties = {
  width: '100%',
  border: '1px solid var(--whisper)',
  borderRadius: 4,
  padding: '2px 6px',
  fontSize: 13,
  fontWeight: 600,
  color: 'var(--ink)',
  backgroundColor: 'rgba(97, 114, 243, 0.04)',
  outline: 'none',
  fontFamily: 'inherit',
};

const editableTextareaStyle: React.CSSProperties = {
  width: '100%',
  border: '1px solid var(--whisper)',
  borderRadius: 6,
  padding: '6px 10px',
  fontSize: 13,
  color: 'var(--stone)',
  backgroundColor: 'rgba(97, 114, 243, 0.04)',
  outline: 'none',
  resize: 'vertical',
  fontFamily: 'inherit',
  lineHeight: 1.5,
  marginBottom: 12,
};

export const PersonaCard = React.memo(PersonaCardInner);
