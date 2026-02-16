const router = require('express').Router();
const auth = require('../middleware/auth');
const { createNotification } = require('./notifications');

const VALID_STATUSES = new Set(['active', 'lapsed', 'prospect']);

function normalizeStatus(status) {
  if (!status || typeof status !== 'string') return null;
  const value = status.trim().toLowerCase();
  if (VALID_STATUSES.has(value)) return value;
  return null;
}

function extractDomain(email) {
  if (!email || typeof email !== 'string') return null;
  const parts = email.split('@');
  if (parts.length !== 2) return null;
  return parts[1].trim().toLowerCase() || null;
}

function sanitizeBrandKit(input) {
  const defaults = { colors: [], fonts: [], assets: [] };
  if (!input || typeof input !== 'object') return defaults;

  const sanitizeList = (arr) =>
    Array.isArray(arr)
      ? arr
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean)
      : [];

  const sanitizeAssets = Array.isArray(input.assets)
    ? input.assets
      .map((asset) => {
        if (!asset || typeof asset !== 'object') return null;
        const label = typeof asset.label === 'string' ? asset.label.trim() : '';
        const url = typeof asset.url === 'string' ? asset.url.trim() : '';
        const type = typeof asset.type === 'string' ? asset.type.trim().toLowerCase() : 'link';
        if (!label && !url) return null;
        return {
          label: label || url,
          url,
          type: ['file', 'link'].includes(type) ? type : 'link',
        };
      })
      .filter(Boolean)
    : [];

  return {
    colors: sanitizeList(input.colors),
    fonts: sanitizeList(input.fonts),
    assets: sanitizeAssets,
  };
}

async function ensureUniqueIdentifiers(queryFn, { domain, email }, currentId = null) {
  if (domain) {
    const r = await queryFn('SELECT id, company_name FROM clients WHERE company_domain = $1', [domain]);
    const existingDomain = r.rows[0];
    if (existingDomain && existingDomain.id !== currentId) {
      const err = new Error(`A client for domain ${domain} already exists (${existingDomain.company_name || domain})`);
      err.status = 409;
      throw err;
    }
  }
  if (email) {
    const normalizedEmail = email.trim().toLowerCase();
    const r = await queryFn('SELECT id, company_name FROM clients WHERE primary_poc_email = $1', [normalizedEmail]);
    const existingEmail = r.rows[0];
    if (existingEmail && existingEmail.id !== currentId) {
      const err = new Error(`Primary contact email ${normalizedEmail} already exists (${existingEmail.company_name || normalizedEmail})`);
      err.status = 409;
      throw err;
    }
  }
}

// Helper to flatten decision makers into CSV columns
function flattenDecisionMakers(decisionMakers, maxCount = 5) {
  const result = {};

  // Handle null/undefined
  if (!decisionMakers) {
    for (let i = 0; i < maxCount; i += 1) {
      result[`dm${i + 1}_name`] = '';
      result[`dm${i + 1}_email`] = '';
      result[`dm${i + 1}_phone`] = '';
      result[`dm${i + 1}_designation`] = '';
    }
    return result;
  }

  // Normalize to array
  let dms = [];
  if (Array.isArray(decisionMakers)) {
    dms = decisionMakers;
  } else if (typeof decisionMakers === 'object') {
    // Single object
    dms = [decisionMakers];
  } else if (typeof decisionMakers === 'string') {
    // Try to parse JSON string
    try {
      const parsed = JSON.parse(decisionMakers);
      dms = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      // Not JSON, skip
      dms = [];
    }
  }

  for (let i = 0; i < maxCount; i += 1) {
    const dm = dms[i] || {};
    result[`dm${i + 1}_name`] = (dm.name || '').trim();
    result[`dm${i + 1}_email`] = (dm.email || '').trim();
    result[`dm${i + 1}_phone`] = (dm.phone || '').trim();
    result[`dm${i + 1}_designation`] = (dm.designation || '').trim();
  }
  return result;
}

// Helper to flatten day-to-day POCs into CSV columns
function flattenDayToDayPOCs(pocs, maxCount = 5) {
  const result = {};

  // Handle null/undefined
  if (!pocs) {
    for (let i = 0; i < maxCount; i += 1) {
      result[`poc${i + 1}_name`] = '';
      result[`poc${i + 1}_email`] = '';
      result[`poc${i + 1}_phone`] = '';
      result[`poc${i + 1}_whatsapp`] = '';
      result[`poc${i + 1}_designation`] = '';
    }
    return result;
  }

  // Normalize to array
  let pocArray = [];
  if (Array.isArray(pocs)) {
    pocArray = pocs;
  } else if (typeof pocs === 'object') {
    // Single object
    pocArray = [pocs];
  } else if (typeof pocs === 'string') {
    // Try to parse JSON string
    try {
      const parsed = JSON.parse(pocs);
      pocArray = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      // Not JSON, skip
      pocArray = [];
    }
  }

  for (let i = 0; i < maxCount; i += 1) {
    const poc = pocArray[i] || {};
    result[`poc${i + 1}_name`] = (poc.name || '').trim();
    result[`poc${i + 1}_email`] = (poc.email || '').trim();
    result[`poc${i + 1}_phone`] = (poc.phone || '').trim();
    result[`poc${i + 1}_whatsapp`] = (poc.whatsapp || '').trim();
    result[`poc${i + 1}_designation`] = (poc.designation || '').trim();
  }
  return result;
}

// Helper to parse decision makers from CSV columns
function parseDecisionMakers(record) {
  const dms = [];
  for (let i = 1; i <= 5; i += 1) {
    const name = record[`dm${i}_name`] || record[`decision_maker_${i}_name`] || '';
    const email = record[`dm${i}_email`] || record[`decision_maker_${i}_email`] || '';
    const phone = record[`dm${i}_phone`] || record[`decision_maker_${i}_phone`] || '';
    const designation = record[`dm${i}_designation`] || record[`decision_maker_${i}_designation`] || '';

    if (name || email || phone) {
      dms.push({ name: name.trim(), email: email.trim(), phone: phone.trim(), designation: designation.trim() });
    }
  }

  // Fallback: try parsing from JSON string if old format exists
  if (dms.length === 0 && record.decision_makers) {
    try {
      const parsed = JSON.parse(record.decision_makers);
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      // Ignore parse errors
    }
  }

  return dms.length > 0 ? dms : null;
}

// Helper to parse day-to-day POCs from CSV columns
function parseDayToDayPOCs(record) {
  const pocs = [];
  for (let i = 1; i <= 5; i += 1) {
    const name = record[`poc${i}_name`] || record[`poc_${i}_name`] || '';
    const email = record[`poc${i}_email`] || record[`poc_${i}_email`] || '';
    const phone = record[`poc${i}_phone`] || record[`poc_${i}_phone`] || '';
    const whatsapp = record[`poc${i}_whatsapp`] || record[`poc_${i}_whatsapp`] || '';
    const designation = record[`poc${i}_designation`] || record[`poc_${i}_designation`] || '';

    if (name || email || phone || whatsapp) {
      pocs.push({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim(),
        designation: designation.trim(),
        whatsappSameAsPhone: whatsapp === phone
      });
    }
  }

  // Fallback: try parsing from JSON string if old format exists
  if (pocs.length === 0 && record.day_to_day_pocs) {
    try {
      const parsed = JSON.parse(record.day_to_day_pocs);
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      // Ignore parse errors
    }
  }

  return pocs.length > 0 ? pocs : null;
}

function toCsv(rows) {
  if (!rows?.length) return '';

  // Base columns
  const baseColumns = [
    'company_name',
    'brand_name',
    'industry_niche',
    'location_timezone',
    'status',
    'primary_poc_name',
    'primary_poc_email',
    'primary_poc_phone',
    'company_domain',
  ];

  // Decision maker columns (up to 5)
  const dmColumns = [];
  for (let i = 1; i <= 5; i += 1) {
    dmColumns.push(`dm${i}_name`, `dm${i}_email`, `dm${i}_phone`, `dm${i}_designation`);
  }

  // Day-to-day POC columns (up to 5)
  const pocColumns = [];
  for (let i = 1; i <= 5; i += 1) {
    pocColumns.push(`poc${i}_name`, `poc${i}_email`, `poc${i}_phone`, `poc${i}_whatsapp`, `poc${i}_designation`);
  }

  // Other columns
  const otherColumns = [
    'escalation_matrix',
    'existing_assets_link',
    'social_media_handles',
    'access_status',
    'brand_guidelines_file',
    'contract_type',
    'service_mix',
    'retainer_amount',
    'payment_terms',
    'billing_cycle',
    'gst_tax_id',
    'contract_start_date',
    'contract_end_date',
    'contract_file',
    'project_folder_link',
    'communication_channel',
    'reporting_frequency',
    'kickoff_meeting_date',
    'logo_url',
    'notes',
  ];

  const columns = [...baseColumns, ...dmColumns, ...pocColumns, ...otherColumns];

  const escapeValue = (value) => {
    if (value === null || value === undefined || value === '') return '';
    const str = typeof value === 'string' ? value : (typeof value === 'object' ? JSON.stringify(value) : String(value));
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const header = columns.join(',');
  const lines = rows.map((row) => {
    // Flatten decision makers and POCs
    // Try multiple possible field names
    const decisionMakerData = row.decision_maker || row.decision_makers || null;
    const pocData = row.day_to_day_poc || row.day_to_day_pocs || null;

    const dmFlat = flattenDecisionMakers(decisionMakerData);
    const pocFlat = flattenDayToDayPOCs(pocData);

    // Merge with row data (flattened data takes precedence)
    const flatRow = { ...row, ...dmFlat, ...pocFlat };

    return columns.map((col) => escapeValue(flatRow[col])).join(',');
  });

  return [header, ...lines].join('\n');
}

// ... (existing code)

function parseCsv(csv) {
  const rows = [];
  let current = '';
  let inQuotes = false;
  const lines = [];

  for (let i = 0; i < csv.length; i += 1) {
    const char = csv[i];
    if (char === '"') {
      if (inQuotes && csv[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      rows.push(current);
      current = '';
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (current || rows.length) {
        rows.push(current);
        lines.push(rows.splice(0));
        current = '';
      }
    } else {
      current += char;
    }
  }
  if (current || rows.length) {
    rows.push(current);
    lines.push(rows);
  }

  if (!lines.length) return [];
  const header = lines.shift().map((h) => h.trim());
  return lines
    .filter((line) => line.some((cell) => cell && cell.trim()))
    .map((line) => {
      const record = {};
      header.forEach((key, idx) => {
        record[key] = (line[idx] || '').trim();
      });
      return record;
    });
}

async function fetchClientNotes(queryFn, clientId) {
  const r = await queryFn(
    `SELECT cn.id, cn.content, cn.created_at, cn.created_by, p.id AS p_id, p.full_name, p.email
     FROM client_notes cn LEFT JOIN profiles p ON cn.created_by = p.id
     WHERE cn.client_id = $1 ORDER BY cn.created_at DESC`,
    [clientId]
  );
  return (r.rows || []).map((note) => ({
    id: note.id,
    content: note.content,
    created_at: note.created_at,
    created_by: note.created_by,
    author: note.p_id ? { id: note.p_id, full_name: note.full_name, email: note.email } : null,
  }));
}

router.get('/', auth, async (req, res) => {
  try {
    const { search = '', status, archived } = req.query || {};
    const normalizedStatus = normalizeStatus(status);
    const term = typeof search === 'string' ? search.trim() : '';
    const showArchived = archived === 'true' || archived === true;

    let whereClause = '1=1';
    const params = [];
    let idx = 1;
    if (showArchived) {
      whereClause += ' AND is_archived = true';
    } else {
      whereClause += ' AND (is_archived IS NULL OR is_archived = false)';
    }
    if (term) {
      whereClause += ` AND (company_name ILIKE $${idx} OR primary_poc_name ILIKE $${idx} OR primary_poc_email ILIKE $${idx} OR company_domain ILIKE $${idx})`;
      params.push(`%${term}%`);
      idx++;
    }
    if (normalizedStatus) {
      whereClause += ` AND status = $${idx}`;
      params.push(normalizedStatus);
    }

    const result = await req.db.query(
      `SELECT id, company_name, primary_poc_name, primary_poc_email, primary_poc_phone, company_domain, logo_url, status, contract_type, notes, is_archived, client_metadata, created_at, updated_at
       FROM clients WHERE ${whereClause} ORDER BY company_name ASC`,
      params
    );
    res.json(result.rows || []);
  } catch (e) {
    console.error('GET /api/clients error', e);
    res.status(500).json({ error: e.message || 'Server error' });
  }
});

router.post('/import', auth, async (req, res) => {
  try {
    const csv = req.body?.csv;
    if (!csv || typeof csv !== 'string') {
      return res.status(422).json({ error: 'CSV payload is required' });
    }

    const records = parseCsv(csv);
    if (!records.length) return res.status(400).json({ error: 'No records found in CSV' });

    let imported = 0;
    const errors = [];

    // eslint-disable-next-line no-restricted-syntax
    for (const record of records) {
      const companyName = record.company_name || record.Company || record.company || '';
      if (!companyName.trim()) {
        errors.push({ record, error: 'Missing company_name' });
        // eslint-disable-next-line no-continue
        continue;
      }

      const primaryEmail = (record.primary_poc_email || record.primary_email || '').trim().toLowerCase() || null;
      const domain = (record.company_domain || '').trim().toLowerCase() || extractDomain(primaryEmail);

      try {
        await ensureUniqueIdentifiers(req.db.query.bind(req.db), { domain, email: primaryEmail });

        // Parse decision makers and day-to-day POCs
        const decisionMakers = parseDecisionMakers(record);
        const dayToDayPOCs = parseDayToDayPOCs(record);

        // Parse service_mix (can be semicolon-separated or JSON array)
        let serviceMix = [];
        if (record.service_mix) {
          if (record.service_mix.includes(';')) {
            serviceMix = record.service_mix.split(';').map(s => s.trim()).filter(Boolean);
          } else {
            try {
              const parsed = JSON.parse(record.service_mix);
              serviceMix = Array.isArray(parsed) ? parsed : [];
            } catch {
              // If not JSON, treat as single value
              serviceMix = [record.service_mix.trim()].filter(Boolean);
            }
          }
        }

        // Build client_metadata
        const client_metadata = {
          brand_name: (record.brand_name || '').trim() || null,
          industry_niche: (record.industry_niche || '').trim() || null,
          location_timezone: (record.location_timezone || '').trim() || null,
          decision_maker: decisionMakers,
          day_to_day_poc: dayToDayPOCs,
          escalation_matrix: (record.escalation_matrix || '').trim() || null,
          existing_assets_link: (record.existing_assets_link || '').trim() || null,
          social_media_handles: (() => {
            try {
              return record.social_media_handles ? JSON.parse(record.social_media_handles) : {};
            } catch {
              return {};
            }
          })(),
          access_status: (() => {
            try {
              return record.access_status ? JSON.parse(record.access_status) : {};
            } catch {
              return {};
            }
          })(),
          brand_guidelines_file: record.brand_guidelines_file || null,
          service_mix: serviceMix,
          retainer_amount: record.retainer_amount ? String(record.retainer_amount).trim() : null,
          payment_terms: (record.payment_terms || '').trim() || null,
          billing_cycle: (record.billing_cycle || '').trim() || null,
          gst_tax_id: (record.gst_tax_id || '').trim() || null,
          contract_start_date: record.contract_start_date || null,
          contract_end_date: record.contract_end_date || null,
          contract_file: record.contract_file || null,
          project_folder_link: (record.project_folder_link || '').trim() || null,
          communication_channel: (record.communication_channel || '').trim() || null,
          reporting_frequency: (record.reporting_frequency || '').trim() || null,
          kickoff_meeting_date: record.kickoff_meeting_date || null,
        };

        const payload = {
          company_name: companyName.trim(),
          primary_poc_name: (record.primary_poc_name || '').trim() || null,
          primary_poc_email: primaryEmail,
          primary_poc_phone: (record.primary_poc_phone || '').trim() || null,
          company_domain: domain,
          logo_url: record.logo_url || null,
          notes: (record.notes || '').trim() || null,
          status: normalizeStatus(record.status) || 'prospect',
          contract_type: record.contract_type || null,
          brand_kit: sanitizeBrandKit(
            record.brand_kit
              ? (() => {
                try {
                  return JSON.parse(record.brand_kit);
                } catch {
                  return null;
                }
              })()
              : null
          ),
          client_metadata,
          created_by: req.auth.user.id,
          updated_by: req.auth.user.id,
        };

        try {
          const cols = Object.keys(payload).join(', ');
          const placeholders = Object.keys(payload).map((_, i) => `$${i + 1}`).join(', ');
          await req.db.query(`INSERT INTO clients (${cols}) VALUES (${placeholders})`, Object.values(payload));
          imported += 1;
        } catch (insertErr) {
          if (insertErr.message && insertErr.message.includes('client_metadata')) {
            delete payload.client_metadata;
            const existingNotes = payload.notes || '';
            payload.notes = existingNotes ? `${existingNotes}\n\n[CLIENT_METADATA]:${JSON.stringify(client_metadata)}` : `[CLIENT_METADATA]:${JSON.stringify(client_metadata)}`;
            try {
              const cols = Object.keys(payload).join(', ');
              const placeholders = Object.keys(payload).map((_, i) => `$${i + 1}`).join(', ');
              await req.db.query(`INSERT INTO clients (${cols}) VALUES (${placeholders})`, Object.values(payload));
              imported += 1;
            } catch (retryErr) {
              errors.push({ record, error: retryErr.message });
            }
          } else {
            errors.push({ record, error: insertErr.message });
          }
        }
      } catch (err) {
        errors.push({ record, error: err.message });
      }
    }

    res.json({ imported, skipped: errors.length, errors });
  } catch (e) {
    console.error('POST /api/clients/import error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/export/csv', auth, async (req, res) => {
  try {
    const result = await req.db.query('SELECT * FROM clients ORDER BY company_name ASC');
    const data = result.rows || [];

    console.log(`[CSV Export] Found ${data?.length || 0} clients`);

    const flattenedData = (data || []).map(client => {
      // Try to get metadata from client_metadata column first
      // Supabase JSONB columns might be returned as objects or strings
      let metadata = {};

      if (client.client_metadata) {
        if (typeof client.client_metadata === 'string') {
          try {
            metadata = JSON.parse(client.client_metadata);
          } catch (e) {
            console.warn('Failed to parse client_metadata as JSON string for client', client.company_name, e);
            metadata = {};
          }
        } else if (typeof client.client_metadata === 'object') {
          metadata = client.client_metadata;
        }
      }

      // If metadata is stored in notes (fallback for older schema), try to parse it
      if (!metadata || Object.keys(metadata).length === 0) {
        if (client.notes) {
          const metadataMatch = client.notes.match(/\[CLIENT_METADATA\]:(.+)/s);
          if (metadataMatch) {
            try {
              metadata = JSON.parse(metadataMatch[1]);
            } catch (e) {
              console.warn('Failed to parse metadata from notes for client', client.company_name, e);
            }
          }
        }
      }

      // Extract decision_maker and day_to_day_poc from metadata
      // Handle both singular and plural forms, and arrays vs single objects
      let decisionMaker = metadata.decision_maker || metadata.decision_makers || null;
      let dayToDayPOC = metadata.day_to_day_poc || metadata.day_to_day_pocs || null;

      // Debug logging - log all clients to see what's in metadata
      console.log(`\n[CSV Export] Client: ${client.company_name}`);
      console.log(`  Raw client_metadata type:`, typeof client.client_metadata);
      console.log(`  Raw client_metadata:`, JSON.stringify(client.client_metadata));
      console.log(`  Parsed metadata keys:`, Object.keys(metadata));
      console.log(`  decision_maker from metadata:`, JSON.stringify(metadata.decision_maker));
      console.log(`  day_to_day_poc from metadata:`, JSON.stringify(metadata.day_to_day_poc));
      console.log(`  Final decisionMaker (after normalization):`, JSON.stringify(decisionMaker));
      console.log(`  Final dayToDayPOC (after normalization):`, JSON.stringify(dayToDayPOC));

      // Normalize to arrays if they're single objects
      if (decisionMaker && !Array.isArray(decisionMaker)) {
        decisionMaker = [decisionMaker];
      }
      if (dayToDayPOC && !Array.isArray(dayToDayPOC)) {
        dayToDayPOC = [dayToDayPOC];
      }

      // Handle service_mix - convert array to semicolon-separated string for CSV
      let serviceMixStr = '';
      if (metadata.service_mix) {
        if (Array.isArray(metadata.service_mix)) {
          serviceMixStr = metadata.service_mix.filter(Boolean).join('; ');
        } else if (typeof metadata.service_mix === 'string') {
          serviceMixStr = metadata.service_mix;
        }
      }

      return {
        ...client,
        ...metadata,
        // Ensure decision_maker and day_to_day_poc are available for flattening
        decision_maker: decisionMaker,
        decision_makers: decisionMaker,
        day_to_day_poc: dayToDayPOC,
        day_to_day_pocs: dayToDayPOC,
        service_mix: serviceMixStr,
      };
    });

    const csv = toCsv(flattenedData);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="client-directory.csv"');
    res.send(csv);
  } catch (e) {
    console.error('GET /api/clients/export/csv error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const clientResult = await req.db.query(
      `SELECT id, company_name, primary_poc_name, primary_poc_email, primary_poc_phone, company_domain, logo_url, brand_kit, notes, status, contract_type, is_archived, client_metadata, created_at, updated_at
       FROM clients WHERE id = $1`,
      [id]
    );
    const client = clientResult.rows[0];
    if (!client) return res.status(404).json({ error: 'Client not found' });

    const notes = await fetchClientNotes(req.db.query.bind(req.db), id);

    // Fallback: if client_metadata is null, try to parse from notes
    let finalMetadata = client.client_metadata;
    if (!finalMetadata && client.notes) {
      const metadataMatch = client.notes.match(/\[CLIENT_METADATA\]:(.+)/s);
      if (metadataMatch) {
        try {
          finalMetadata = JSON.parse(metadataMatch[1]);
        } catch (e) {
          console.error('Failed to parse metadata from notes', e);
        }
      }
    }

    res.json({ ...client, client_metadata: finalMetadata, notes_history: notes });
  } catch (e) {
    console.error('GET /api/clients/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/', auth, async (req, res) => {
  try {
    const actorId = req.auth.user.id;
    const {
      company_name,
      brand_name,
      industry_niche,
      location_timezone,
      decision_maker,
      day_to_day_poc,
      escalation_matrix,
      existing_assets_link,
      social_media_handles,
      access_status,
      brand_guidelines_file,
      contract_type,
      service_mix,
      retainer_amount,
      payment_terms,
      billing_cycle,
      gst_tax_id,
      contract_start_date,
      contract_end_date,
      contract_file,
      project_folder_link,
      communication_channel,
      reporting_frequency,
      team_assignment,
      kickoff_meeting_date,
      primary_poc_name,
      primary_poc_email,
      primary_poc_phone,
      company_domain,
      logo_url,
      brand_kit,
      notes,
      status,
      ad_payment_mode,
    } = req.body || {};

    if (!company_name || typeof company_name !== 'string' || !company_name.trim()) {
      return res.status(422).json({ error: 'Company name is required' });
    }

    const normalizedStatus = normalizeStatus(status) || 'prospect';
    const normalizedEmail = primary_poc_email?.trim().toLowerCase() || null;
    const domain = company_domain?.trim().toLowerCase() || extractDomain(normalizedEmail);

    await ensureUniqueIdentifiers(req.db.query.bind(req.db), { domain, email: normalizedEmail });

    // Store extended client data in a JSON field
    const client_metadata = {
      brand_name: brand_name?.trim() || null,
      industry_niche: industry_niche?.trim() || null,
      location_timezone: location_timezone?.trim() || null,
      decision_maker: decision_maker || null,
      day_to_day_poc: Array.isArray(day_to_day_poc) ? day_to_day_poc : (day_to_day_poc ? [day_to_day_poc] : []),
      escalation_matrix: escalation_matrix?.trim() || null,
      existing_assets_link: existing_assets_link?.trim() || null,
      social_media_handles: social_media_handles || {},
      access_status: access_status || {},
      brand_guidelines_file: brand_guidelines_file || null,
      service_mix: Array.isArray(service_mix) ? service_mix : [],
      retainer_amount: retainer_amount != null ? String(retainer_amount).trim() || null : null,
      payment_terms: payment_terms?.trim() || null,
      billing_cycle: billing_cycle?.trim() || null,
      gst_tax_id: gst_tax_id?.trim() || null,
      ad_payment_mode: ad_payment_mode || 'DIRECT',
      contract_start_date: contract_start_date || null,
      contract_end_date: contract_end_date || null,
      contract_file: contract_file || null,
      project_folder_link: project_folder_link?.trim() || null,
      communication_channel: communication_channel?.trim() || null,
      reporting_frequency: reporting_frequency?.trim() || null,
      team_assignment: team_assignment || {},
      kickoff_meeting_date: kickoff_meeting_date || null,
    };

    // Normalize contract_type
    const normalizedContractType = contract_type?.trim() || null;
    const validContractTypes = ['one-time-project', 'ongoing-retainer'];
    const finalContractType = normalizedContractType && validContractTypes.includes(normalizedContractType)
      ? normalizedContractType
      : null;

    const payload = {
      company_name: company_name.trim(),
      primary_poc_name: primary_poc_name?.trim() || null,
      primary_poc_email: normalizedEmail,
      primary_poc_phone: primary_poc_phone?.trim() || null,
      company_domain: domain,
      logo_url: logo_url || null,
      brand_kit: sanitizeBrandKit(brand_kit),
      notes: notes?.trim() || null,
      status: normalizedStatus,
      contract_type: finalContractType,
      created_by: actorId,
      updated_by: actorId,
    };

    // Only include client_metadata if we have extended data
    // If column doesn't exist, we'll store in notes as JSON (handled in error catch)
    const hasExtendedData = Object.values(client_metadata).some(v => v !== null && v !== undefined && (typeof v !== 'object' || Object.keys(v).length > 0));

    if (hasExtendedData) {
      // Try to include client_metadata - if column doesn't exist, error handler will store in notes
      payload.client_metadata = client_metadata;
    }

    let data;
    try {
      const cols = Object.keys(payload).join(', ');
      const placeholders = Object.keys(payload).map((_, i) => `$${i + 1}`).join(', ');
      const insertResult = await req.db.query(
        `INSERT INTO clients (${cols}) VALUES (${placeholders}) RETURNING id, company_name, primary_poc_name, primary_poc_email, primary_poc_phone, company_domain, logo_url, brand_kit, notes, status, contract_type, created_at, updated_at`,
        Object.values(payload)
      );
      data = insertResult.rows[0];
    } catch (insertErr) {
      if (insertErr.message && insertErr.message.includes('client_metadata')) {
        delete payload.client_metadata;
        const existingNotes = payload.notes || '';
        payload.notes = existingNotes ? `${existingNotes}\n\n[CLIENT_METADATA]:${JSON.stringify(client_metadata)}` : `[CLIENT_METADATA]:${JSON.stringify(client_metadata)}`;
        const cols = Object.keys(payload).join(', ');
        const placeholders = Object.keys(payload).map((_, i) => `$${i + 1}`).join(', ');
        const retryResult = await req.db.query(
          `INSERT INTO clients (${cols}) VALUES (${placeholders}) RETURNING id, company_name, primary_poc_name, primary_poc_email, primary_poc_phone, company_domain, logo_url, brand_kit, notes, status, contract_type, created_at, updated_at`,
          Object.values(payload)
        );
        data = retryResult.rows[0];
      } else {
        return res.status(400).json({ error: insertErr.message });
      }
    }

    if (data && team_assignment) {
      const clientName = company_name.trim();
      const kickoffDate = kickoff_meeting_date || 'TBD';

      const teamMembers = [
        { id: team_assignment.account_manager_id, role: 'Account Manager' },
        { id: team_assignment.content_writer_id, role: 'Content Writer' },
        { id: team_assignment.designer_id, role: 'Designer' },
        { id: team_assignment.performance_marketer_id, role: 'Performance Marketer' },
      ].filter(member => member.id);

      // Fire-and-forget notifications
      teamMembers.forEach((member) => {
        createNotification(
          req.db.query,
          member.id,
          'client_assignment',
          'New Client Assignment',
          `You have been assigned to ${clientName} as ${member.role}. Kickoff meeting is on ${kickoffDate}.`,
          `/clients/${data.id}`,
          { client_id: data.id, client_name: clientName, role: member.role, kickoff_date: kickoffDate }
        ).catch(err => console.error('Error creating client assignment notification:', err));
      });
    }

    res.status(201).json(data);
  } catch (e) {
    console.error('POST /api/clients error', e);
    res.status(e.status || 500).json({ error: e.message || 'Server error' });
  }
});

router.patch('/:id', auth, async (req, res) => {
  try {
    const actorId = req.auth.user.id;
    const { id } = req.params;
    const {
      company_name,
      brand_name,
      industry_niche,
      location_timezone,
      decision_maker,
      day_to_day_poc,
      escalation_matrix,
      existing_assets_link,
      social_media_handles,
      access_status,
      brand_guidelines_file,
      contract_type,
      service_mix,
      retainer_amount,
      payment_terms,
      billing_cycle,
      gst_tax_id,
      contract_start_date,
      contract_end_date,
      contract_file,
      project_folder_link,
      communication_channel,
      reporting_frequency,
      team_assignment,
      kickoff_meeting_date,
      primary_poc_name,
      primary_poc_email,
      primary_poc_phone,
      company_domain,
      logo_url,
      brand_kit,
      notes,
      status,
      client_metadata,
      ad_payment_mode,
    } = req.body || {};

    const existingResult = await req.db.query('SELECT id, notes FROM clients WHERE id = $1', [id]);
    const existing = existingResult.rows[0];
    if (!existing) return res.status(404).json({ error: 'Client not found' });

    const update = {};
    if (typeof company_name === 'string' && company_name.trim()) update.company_name = company_name.trim();
    if (typeof primary_poc_name === 'string') update.primary_poc_name = primary_poc_name.trim() || null;
    if (typeof primary_poc_phone === 'string') update.primary_poc_phone = primary_poc_phone.trim() || null;
    if (typeof notes === 'string') update.notes = notes.trim() || null;
    if (typeof logo_url === 'string') update.logo_url = logo_url || null;
    if (brand_kit !== undefined) update.brand_kit = sanitizeBrandKit(brand_kit);
    if (status !== undefined) {
      const normalizedStatus = normalizeStatus(status);
      if (!normalizedStatus) return res.status(422).json({ error: 'Invalid status' });
      update.status = normalizedStatus;
    }
    if (contract_type !== undefined) {
      const normalizedContractType = contract_type?.trim() || null;
      const validContractTypes = ['one-time-project', 'ongoing-retainer'];
      update.contract_type = normalizedContractType && validContractTypes.includes(normalizedContractType)
        ? normalizedContractType
        : null;
    }
    if (primary_poc_email !== undefined) {
      const normalizedEmail = primary_poc_email?.trim().toLowerCase() || null;
      update.primary_poc_email = normalizedEmail;
      await ensureUniqueIdentifiers(req.db.query.bind(req.db), { domain: company_domain?.trim().toLowerCase() || extractDomain(normalizedEmail), email: normalizedEmail }, id);
    } else if (company_domain !== undefined) {
      const normalizedDomain = company_domain?.trim().toLowerCase() || null;
      update.company_domain = normalizedDomain;
      await ensureUniqueIdentifiers(req.db.query.bind(req.db), { domain: normalizedDomain }, id);
    }

    // Handle client_metadata - store in notes as JSON if column doesn't exist
    if (client_metadata !== undefined || brand_name !== undefined || industry_niche !== undefined) {
      // Try to parse existing metadata from notes if stored there
      let existingMetadata = {};
      if (existing?.notes) {
        const metadataMatch = existing.notes.match(/\[CLIENT_METADATA\]:(.+)/s);
        if (metadataMatch) {
          try {
            existingMetadata = JSON.parse(metadataMatch[1]);
          } catch (e) {
            // Ignore parse errors
          }
        }
      }

      const newMetadata = {
        ...existingMetadata,
        ...(client_metadata || {}),
        ...(brand_name !== undefined && { brand_name: brand_name?.trim() || null }),
        ...(industry_niche !== undefined && { industry_niche: industry_niche?.trim() || null }),
        ...(location_timezone !== undefined && { location_timezone: location_timezone?.trim() || null }),
        ...(decision_maker !== undefined && { decision_maker }),
        ...(day_to_day_poc !== undefined && { day_to_day_poc: Array.isArray(day_to_day_poc) ? day_to_day_poc : (day_to_day_poc ? [day_to_day_poc] : []) }),
        ...(escalation_matrix !== undefined && { escalation_matrix: escalation_matrix?.trim() || null }),
        ...(existing_assets_link !== undefined && { existing_assets_link: existing_assets_link?.trim() || null }),
        ...(social_media_handles !== undefined && { social_media_handles: social_media_handles || {} }),
        ...(access_status !== undefined && { access_status: access_status || {} }),
        ...(brand_guidelines_file !== undefined && { brand_guidelines_file: brand_guidelines_file || null }),
        ...(service_mix !== undefined && { service_mix: Array.isArray(service_mix) ? service_mix : [] }),
        ...(retainer_amount !== undefined && { retainer_amount: retainer_amount != null ? String(retainer_amount).trim() || null : null }),
        ...(payment_terms !== undefined && { payment_terms: payment_terms?.trim() || null }),
        ...(billing_cycle !== undefined && { billing_cycle: billing_cycle?.trim() || null }),
        ...(gst_tax_id !== undefined && { gst_tax_id: gst_tax_id?.trim() || null }),
        ...(ad_payment_mode !== undefined && { ad_payment_mode }),
        ...(contract_start_date !== undefined && { contract_start_date: contract_start_date || null }),
        ...(contract_end_date !== undefined && { contract_end_date: contract_end_date || null }),
        ...(contract_file !== undefined && { contract_file: contract_file || null }),
        ...(project_folder_link !== undefined && { project_folder_link: project_folder_link?.trim() || null }),
        ...(communication_channel !== undefined && { communication_channel: communication_channel?.trim() || null }),
        ...(reporting_frequency !== undefined && { reporting_frequency: reporting_frequency?.trim() || null }),
        ...(team_assignment !== undefined && { team_assignment: team_assignment || {} }),
        ...(kickoff_meeting_date !== undefined && { kickoff_meeting_date: kickoff_meeting_date || null }),
      };

      // Try to update client_metadata column, but fallback to notes if it doesn't exist
      update.client_metadata = newMetadata;

      // We'll handle the fallback in the actual update call error handler
      // to be more robust against schema differences
    }

    if (!Object.keys(update).length) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    update.updated_by = actorId;

    const { buildUpdateSet } = require('../lib/db-helpers');
    const { setClause, values } = buildUpdateSet(update);
    if (!setClause) return res.status(400).json({ error: 'No fields to update' });

    try {
      const updateResult = await req.db.query(
        `UPDATE clients SET ${setClause} WHERE id = $${values.length + 1} RETURNING id, company_name, primary_poc_name, primary_poc_email, primary_poc_phone, company_domain, logo_url, brand_kit, notes, status, contract_type, client_metadata, created_at, updated_at`,
        [...values, id]
      );
      res.json(updateResult.rows[0]);
    } catch (updateErr) {
      if (updateErr.message && updateErr.message.includes('client_metadata')) {
        const metadataToStore = update.client_metadata;
        delete update.client_metadata;
        const existingNotes = update.notes || existing?.notes || '';
        const cleanNotes = existingNotes.replace(/\[CLIENT_METADATA\]:.+/s, '').trim();
        update.notes = cleanNotes ? `${cleanNotes}\n\n[CLIENT_METADATA]:${JSON.stringify(metadataToStore)}` : `[CLIENT_METADATA]:${JSON.stringify(metadataToStore)}`;
        const { setClause: set2, values: vals2 } = buildUpdateSet(update);
        const retryResult = await req.db.query(
          `UPDATE clients SET ${set2} WHERE id = $${vals2.length + 1} RETURNING id, company_name, primary_poc_name, primary_poc_email, primary_poc_phone, company_domain, logo_url, brand_kit, notes, status, contract_type, created_at, updated_at`,
          [...vals2, id]
        );
        return res.json({ ...retryResult.rows[0], client_metadata: metadataToStore });
      }
      return res.status(400).json({ error: updateErr.message });
    }
  } catch (e) {
    console.error('PATCH /api/clients/:id error', e);
    res.status(e.status || 500).json({ error: e.message || 'Server error' });
  }
});

router.post('/:id/notes', auth, async (req, res) => {
  try {
    const actorId = req.auth.user.id;
    const { id } = req.params;
    const { content } = req.body || {};

    if (!content || typeof content !== 'string' || !content.trim()) {
      return res.status(422).json({ error: 'Note cannot be empty' });
    }

    const trimmed = content.trim();
    await req.db.query('INSERT INTO client_notes (client_id, content, created_by) VALUES ($1, $2, $3)', [id, trimmed, actorId]);
    const notes = await fetchClientNotes(req.db.query.bind(req.db), id);
    res.status(201).json(notes);
  } catch (e) {
    console.error('POST /api/clients/:id/notes error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// Archive a client
router.post('/:id/archive', auth, async (req, res) => {
  try {
    const actorId = req.auth.user.id;
    const { id } = req.params;

    const existingResult = await req.db.query('SELECT id, is_archived FROM clients WHERE id = $1', [id]);
    if (!existingResult.rows[0]) return res.status(404).json({ error: 'Client not found' });

    const updateResult = await req.db.query(
      'UPDATE clients SET is_archived = true, updated_by = $1 WHERE id = $2 RETURNING id, company_name, is_archived',
      [actorId, id]
    );
    res.json(updateResult.rows[0]);
  } catch (e) {
    console.error('POST /api/clients/:id/archive error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// Unarchive a client
router.post('/:id/unarchive', auth, async (req, res) => {
  try {
    const actorId = req.auth.user.id;
    const { id } = req.params;

    const existingResult = await req.db.query('SELECT id, is_archived FROM clients WHERE id = $1', [id]);
    if (!existingResult.rows[0]) return res.status(404).json({ error: 'Client not found' });

    const updateResult = await req.db.query(
      'UPDATE clients SET is_archived = false, updated_by = $1 WHERE id = $2 RETURNING id, company_name, is_archived',
      [actorId, id]
    );
    res.json(updateResult.rows[0]);
  } catch (e) {
    console.error('POST /api/clients/:id/unarchive error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;

