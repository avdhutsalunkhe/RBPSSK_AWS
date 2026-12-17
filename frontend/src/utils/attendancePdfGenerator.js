// frontend/src/utils/attendancePdfGenerator.js

/**
 * 1. Generates & prints/saves a Single Employee's Monthly Attendance PDF Report
 * (Available to Allowed User for their own data, and SuperAdmin for any selected user)
 */
export function exportPersonalAttendancePdf(calendarData) {
  if (!calendarData) return;
  const { employeeId, employeeName, designation, unitName, month, summary, records = [] } = calendarData;

  const rowsHtml = records.map((r, idx) => {
    const isRed = r.cellColor === 'RED' || r.isLate || r.isEarlyOut;
    const isAmber = r.status === 'SINGLE_PUNCH_ERROR';
    const rowBg = isRed ? '#fff1f2' : isAmber ? '#fffbeb' : '#ffffff';
    const inStyle = r.inPunchColor === 'RED' || r.isLate
      ? 'color:#be123c; font-weight:800; background:#ffe4e6; padding:2px 6px; border-radius:4px;'
      : 'color:#047857; font-weight:700;';
    const outStyle = r.outPunchColor === 'RED' || r.isEarlyOut
      ? 'color:#be123c; font-weight:800; background:#ffe4e6; padding:2px 6px; border-radius:4px;'
      : isAmber ? 'color:#b45309; font-weight:700;' : 'color:#047857; font-weight:700;';

    return `
      <tr style="background:${rowBg};">
        <td>${idx + 1}</td>
        <td style="font-weight:700;">${r.date}</td>
        <td>${r.shiftLabel || '—'}</td>
        <td style="font-family:monospace; ${inStyle}">${r.inPunch || '—'}</td>
        <td style="font-family:monospace; ${outStyle}">${r.status === 'SINGLE_PUNCH_ERROR' ? 'Missed' : (r.outPunch || '—')}</td>
        <td style="font-weight:700;">${r.status === 'VALID_DUAL' ? `${r.durationHours} hrs` : '—'}</td>
        <td>
          <span style="font-size:10px; font-weight:700; padding:2px 6px; border-radius:4px; background:${
            isRed ? '#e11d48' : isAmber ? '#d97706' : '#059669'
          }; color:#fff;">
            ${r.badgeText || r.status}
          </span>
        </td>
      </tr>
    `;
  }).join('');

  const html = `
    <!DOCTYPE html>
    <html lang="mr">
    <head>
      <meta charset="UTF-8" />
      <title>Attendance_Report_${employeeId}_${month}</title>
      <style>
        @page { size: A4 portrait; margin: 12mm; }
        body { font-family: 'Noto Sans Devanagari', 'Mangal', 'Segoe UI', sans-serif; color: #0f172a; margin: 0; font-size: 11px; }
        .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
        .header h1 { font-size: 16px; margin: 0; font-weight: 800; }
        .header h2 { font-size: 13px; margin: 4px 0 0; color: #334155; }
        .meta { display: flex; justify-content: space-between; background: #f8fafc; border: 1px solid #cbd5e1; padding: 10px 14px; border-radius: 8px; margin-bottom: 12px; }
        .kpis { display: flex; gap: 10px; margin-bottom: 14px; }
        .kpi-box { flex: 1; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; text-align: center; }
        .kpi-box.red { background: #fff1f2; border-color: #fda4af; color: #be123c; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: center; }
        th { background: #f1f5f9; font-weight: 800; font-size: 11px; }
        .sigs { display: flex; justify-content: space-between; margin-top: 45px; font-weight: 700; padding: 0 20px; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>राजारामबापू पाटील सहकारी साखर कारखाना लि., राजारामनगर</h1>
        <h2>वैयक्तिक पंचिंग अहवाल (Personal Biometric Attendance Report) — ${month}</h2>
      </div>
      <div class="meta">
        <div>
          <div><strong>नाव (Name):</strong> ${employeeName || '—'}</div>
          <div><strong>हुद्दा (Designation):</strong> ${designation || '—'}</div>
        </div>
        <div style="text-align:right;">
          <div><strong>Employee ID:</strong> ${employeeId}</div>
          <div><strong>युनिट (Unit):</strong> ${unitName || '—'}</div>
        </div>
      </div>
      <div class="kpis">
        <div class="kpi-box"><div>Present Days</div><strong style="font-size:15px;">${summary?.presentDays || 0}</strong></div>
        <div class="kpi-box red"><div>Late In (Red)</div><strong style="font-size:15px;">${summary?.lateDays || 0} Days</strong></div>
        <div class="kpi-box"><div>Single Punch</div><strong style="font-size:15px;">${summary?.singlePunchDays || 0}</strong></div>
        <div class="kpi-box"><div>Total Hours</div><strong style="font-size:15px;">${summary?.totalHours || 0} hrs</strong></div>
        <div class="kpi-box"><div>Avg Hours/Day</div><strong style="font-size:15px;">${summary?.avgHours || 0} hrs</strong></div>
      </div>
      <table>
        <thead>
          <tr>
            <th>अ.नं.</th>
            <th>तारीख (Date)</th>
            <th>कामाची वेळ (Shift)</th>
            <th>इन पंचिंग (In Punch)</th>
            <th>आऊट पंचिंग (Out Punch)</th>
            <th>एकूण तास (Hours)</th>
            <th>शेरा (Status)</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div class="sigs">
        <div>हेड टाईम किपर</div>
        <div>लेबर ऑफिसर</div>
        <div>खाते प्रमुख स्वाक्षरी</div>
      </div>
      <script>window.onload = () => { window.print(); };</script>
    </body>
    </html>
  `;

  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
  }
}

/**
 * 2. SUPERADMIN ONLY: Generates the Official Multi-User 6-Day Block Landscape PDF Register
 * (Matches the exact RBPSSK "खाते प्रमुख व विभाग प्रमुख पंचिंगचा तपशिल" format with RED late highlights)
 */
export function exportSuperAdminFullRegisterPdf(allUsersData, month) {
  if (!allUsersData || !Array.isArray(allUsersData.employees)) return;

  // Group dates into 6-day chunks just like Sheet1, Sheet1 (2), Sheet1 (3)
  const allDates = allUsersData.dates || [];
  const dateChunks = [];
  for (let i = 0; i < allDates.length; i += 6) {
    dateChunks.push(allDates.slice(i, i + 6));
  }

  const blocksHtml = dateChunks.map((chunk) => {
    const dateHeaders = chunk.map((d) => `
      <th>तारीख</th>
      <th>इन पंचिंग</th>
      <th>आऊट पंचिंग</th>
    `).join('');

    const empRows = allUsersData.employees.map((emp, idx) => {
      const dateCells = chunk.map((d) => {
        const rec = emp.logsByDate?.[d];
        const inStyle = rec?.inPunchColor === 'RED' || rec?.isLate
          ? 'color:#be123c; font-weight:800; background:#ffe4e6;'
          : '';
        const outStyle = rec?.outPunchColor === 'RED' || rec?.isEarlyOut
          ? 'color:#be123c; font-weight:800; background:#ffe4e6;'
          : '';
        const fmtDate = d.split('-').reverse().join('/');
        return `
          <td style="font-size:9px;">${fmtDate}</td>
          <td style="font-family:monospace; font-size:9.5px; ${inStyle}">${rec?.inPunch || ''}</td>
          <td style="font-family:monospace; font-size:9.5px; ${outStyle}">${rec?.outPunch || ''}</td>
        `;
      }).join('');

      return `
        <tr>
          <td>${idx + 1}</td>
          <td style="text-align:left; font-weight:600; white-space:nowrap;">${emp.employeeName}</td>
          <td style="text-align:left; white-space:nowrap;">${emp.designation || ''}</td>
          <td style="white-space:nowrap;">${emp.shiftLabel || ''}</td>
          ${dateCells}
        </tr>
      `;
    }).join('');

    return `
      <div class="block-page">
        <div class="title">राजारामबापू पाटील सहकारी साखर कारखाना लि.,राजारामनगर</div>
        <div class="subtitle">खाते प्रमुख व विभाग प्रमुख पंचिंगचा तपशिल (${month})</div>
        <table>
          <thead>
            <tr>
              <th>अ.नं.</th>
              <th>नाव</th>
              <th>हुद्दा</th>
              <th>कामाची वेळ</th>
              ${dateHeaders}
            </tr>
          </thead>
          <tbody>${empRows}</tbody>
        </table>
      </div>
    `;
  }).join('');

  const html = `
    <!DOCTYPE html>
    <html lang="mr">
    <head>
      <meta charset="UTF-8" />
      <title>HOD_Punch_Register_${month}</title>
      <style>
        @page { size: A4 landscape; margin: 8mm; }
        body { font-family: 'Noto Sans Devanagari', 'Mangal', sans-serif; font-size: 9.5px; color: #000; margin: 0; }
        .block-page { margin-bottom: 18px; page-break-inside: avoid; }
        .title { text-align: center; font-size: 14px; font-weight: 800; }
        .subtitle { text-align: center; font-size: 11px; font-weight: 700; margin-bottom: 6px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #334155; padding: 3px 4px; text-align: center; }
        th { background: #f1f5f9; font-weight: 800; font-size: 9.5px; }
        .sigs { display: flex; justify-content: space-around; margin-top: 35px; font-weight: 800; font-size: 11px; }
      </style>
    </head>
    <body>
      ${blocksHtml}
      <div class="sigs">
        <div>हेड टाईम किपर</div>
        <div>लेबर ऑफिसर</div>
        <div>मॅनेजिंग डायरेक्टर</div>
      </div>
      <script>window.onload = () => { window.print(); };</script>
    </body>
    </html>
  `;

  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
  }
}
