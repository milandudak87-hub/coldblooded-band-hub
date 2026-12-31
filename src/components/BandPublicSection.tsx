import { useState } from 'react'
import { Calendar, Music, ShoppingBag, ExternalLink, Users } from 'lucide-react'

type BandSubTab = 'concerts' | 'music' | 'merch'

const BAND_MEMBERS = [
  { name: 'Milan Dudák', role: 'gitara' },
  { name: 'Michal Dúcky', role: 'gitara' },
  { name: 'Michal Maslák', role: 'bicie' },
  { name: 'Anavrin Taylor', role: 'spev' },
]

export function BandPublicSection() {
  const [subTab, setSubTab] = useState<BandSubTab>('concerts')

  return (
    <div style={{ padding: '16px', overflowY: 'auto', height: '100%' }}>
      <div
        style={{
          backgroundColor: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '14px',
          padding: '16px',
          marginBottom: '16px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800 }}>COLDBLOODED</h2>
            <p style={{ margin: '4px 0 0', fontSize: '14px', color: 'var(--text-secondary)' }}>
              Verejný prehľad z oficiálneho webu kapely
            </p>
          </div>
          <a
            href="https://coldblooded.sk"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: 'var(--accent-red)',
              color: '#FFFFFF',
              textDecoration: 'none',
              padding: '10px 14px',
              borderRadius: '10px',
              fontSize: '14px',
              fontWeight: 700,
            }}
          >
            coldblooded.sk
            <ExternalLink size={16} />
          </a>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '8px',
          marginBottom: '16px',
        }}
      >
        <button
          type="button"
          onClick={() => setSubTab('concerts')}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '12px 8px',
            borderRadius: '10px',
            border: '1px solid var(--border-subtle)',
            backgroundColor: subTab === 'concerts' ? 'var(--accent-red)' : 'var(--bg-card)',
            fontSize: '14px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <Calendar size={16} />
          Koncerty
        </button>

        <button
          type="button"
          onClick={() => setSubTab('music')}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '12px 8px',
            borderRadius: '10px',
            border: '1px solid var(--border-subtle)',
            backgroundColor: subTab === 'music' ? 'var(--accent-red)' : 'var(--bg-card)',
            fontSize: '14px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <Music size={16} />
          Hudba
        </button>

        <button
          type="button"
          onClick={() => setSubTab('merch')}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '12px 8px',
            borderRadius: '10px',
            border: '1px solid var(--border-subtle)',
            backgroundColor: subTab === 'merch' ? 'var(--accent-red)' : 'var(--bg-card)',
            fontSize: '14px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <ShoppingBag size={16} />
          Merch
        </button>
      </div>

      {subTab === 'concerts' && (
        <div
          style={{
            backgroundColor: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '14px',
            padding: '16px',
            marginBottom: '16px',
          }}
        >
          <h3 style={{ margin: '0 0 8px', fontSize: '17px' }}>Koncerty</h3>
          <p style={{ margin: '0 0 12px', fontSize: '15px', color: 'var(--text-secondary)' }}>
            Aktuálne termíny koncertov a festivalov sleduj na oficiálnej stránke kapely.
          </p>
          <a
            href="https://coldblooded.sk"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#FFFFFF', fontWeight: 700, fontSize: '15px' }}
          >
            Otvoriť zoznam koncertov na coldblooded.sk →
          </a>
        </div>
      )}

      {subTab === 'music' && (
        <div
          style={{
            backgroundColor: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '14px',
            padding: '16px',
            marginBottom: '16px',
          }}
        >
          <h3 style={{ margin: '0 0 8px', fontSize: '17px' }}>Hudba</h3>
          <p style={{ margin: '0 0 12px', fontSize: '15px', color: 'var(--text-secondary)' }}>
            Nahrávky, single a odkazy na vypočutie nájdeš na oficiálnom webe kapely.
          </p>
          <a
            href="https://coldblooded.sk"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#FFFFFF', fontWeight: 700, fontSize: '15px' }}
          >
            Prejsť na hudbu na coldblooded.sk →
          </a>
        </div>
      )}

      {subTab === 'merch' && (
        <div
          style={{
            backgroundColor: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '14px',
            padding: '16px',
            marginBottom: '16px',
          }}
        >
          <h3 style={{ margin: '0 0 8px', fontSize: '17px' }}>Merch</h3>
          <p style={{ margin: '0 0 12px', fontSize: '15px', color: 'var(--text-secondary)' }}>
            Oficiálny merch kapely COLDBLOODED je dostupný cez webstránku kapely.
          </p>
          <a
            href="https://coldblooded.sk"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#FFFFFF', fontWeight: 700, fontSize: '15px' }}
          >
            Zobraziť merch na coldblooded.sk →
          </a>
        </div>
      )}

      <div
        style={{
          backgroundColor: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '14px',
          padding: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <Users size={18} color="#DC2626" />
          <h3 style={{ margin: 0, fontSize: '17px' }}>Zostava kapely</h3>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {BAND_MEMBERS.map((member) => (
            <div
              key={member.name}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: 'var(--bg-card)',
                borderRadius: '10px',
                padding: '10px 12px',
                fontSize: '15px',
              }}
            >
              <span style={{ fontWeight: 600 }}>{member.name}</span>
              <span style={{ color: 'var(--text-secondary)' }}>{member.role}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
