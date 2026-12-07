(() => {
  const STORAGE_KEY = 'paydesk-salary-management-employees-v1';
  const SESSION_KEY = 'paydesk-demo-admin-session';
  const DEMO_USER = 'hradmin';
  const DEMO_PASSWORD = 'paydesk123';
  const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const $ = selector => document.querySelector(selector);
  const count = (value, fallback = 0) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const periodInput = $('#pay-period');
  const rows = $('#employee-rows');
  const dialog = $('#employee-dialog');
  const form = $('#employee-form');
  const dialogError = $('#dialog-error');
  let employees = loadEmployees();

  const now = new Date();
  periodInput.value = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');

  function loadEmployees() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      if (!Array.isArray(saved)) return [];
      return saved.filter(item => item && typeof item.key === 'string' && typeof item.employeeId === 'string' && typeof item.name === 'string' && item.monthly)
        .map(item => ({
          ...item,
          active: item.active !== false,
          role: item.role || '',
          monthly: {
            base: Number(item.monthly.base) || 0,
            allowances: Number(item.monthly.allowances) || 0,
            overtimePay: Number(item.monthly.overtimePay) || 0,
            bonus: Number(item.monthly.bonus) || 0,
            deductions: Number(item.monthly.deductions) || 0,
            daysPresent: count(item.monthly.daysPresent ?? 26, 26),
            workingDays: count(item.monthly.workingDays ?? 26, 26),
            overtimeHours: Number(item.monthly.overtimeHours) || 0
          },
          payroll: item.payroll && typeof item.payroll === 'object' ? item.payroll : {}
        }));
    } catch {
      return [];
    }
  }

  function saveEmployees() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(employees));
      return true;
    } catch {
      alert('This browser could not save employee records. Export a payroll CSV before closing this page.');
      return false;
    }
  }

  function setSignedIn(signedIn) {
    $('#login-screen').hidden = signedIn;
    $('#app-shell').hidden = !signedIn;
  }

  try {
    setSignedIn(sessionStorage.getItem(SESSION_KEY) === 'true');
  } catch {
    setSignedIn(false);
  }

  $('#login-form').addEventListener('submit', event => {
    event.preventDefault();
    const username = $('#login-username').value.trim();
    const password = $('#login-password').value;
    if (username !== DEMO_USER || password !== DEMO_PASSWORD) {
      $('#login-error').hidden = false;
      return;
    }
    $('#login-error').hidden = true;
    try { sessionStorage.setItem(SESSION_KEY, 'true'); } catch {}
    setSignedIn(true);
  });
  $('#logout').addEventListener('click', () => {
    try { sessionStorage.removeItem(SESSION_KEY); } catch {}
    setSignedIn(false);
    $('#login-password').value = '';
    $('#login-password').focus();
  });

  function currentPeriod() {
    return periodInput.value || now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  }

  function periodLabel(period) {
    const [year, month] = period.split('-').map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  }

  function cleanPay(pay = {}) {
    return {
      base: Number(pay.base) || 0,
      allowances: Number(pay.allowances) || 0,
      overtimePay: Number(pay.overtimePay) || 0,
      bonus: Number(pay.bonus) || 0,
      deductions: Number(pay.deductions) || 0,
      daysPresent: count(pay.daysPresent ?? 26, 26),
      workingDays: count(pay.workingDays ?? 26, 26),
      overtimeHours: Number(pay.overtimeHours) || 0,
      status: pay.status === 'Paid' ? 'Paid' : 'Pending'
    };
  }

  function payrollFor(employee, period = currentPeriod()) {
    return cleanPay(employee.payroll?.[period] || employee.monthly);
  }

  function totalsFor(employee, period = currentPeriod()) {
    const pay = payrollFor(employee, period);
    const gross = pay.base + pay.allowances + pay.overtimePay + pay.bonus;
    return { ...pay, gross, net: gross - pay.deductions };
  }

  function savePeriodPay(employee, pay, status) {
    if (!employee.payroll) employee.payroll = {};
    employee.payroll[currentPeriod()] = { ...cleanPay(pay), status: status || pay.status || 'Pending' };
  }

  function initials(name) {
    return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() || '').join('');
  }

  function updateDepartmentFilter() {
    const select = $('#department-filter');
    const previous = select.value;
    const departments = [...new Set(employees.map(item => item.department).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    select.replaceChildren(new Option('All departments', ''));
    departments.forEach(department => select.add(new Option(department, department)));
    if (departments.includes(previous)) select.value = previous;
  }

  function visibleEmployees() {
    const query = $('#search').value.trim().toLocaleLowerCase();
    const department = $('#department-filter').value;
    const status = $('#status-filter').value;
    return employees.filter(employee => {
      const text = [employee.employeeId, employee.name, employee.department, employee.role].join(' ').toLocaleLowerCase();
      const isActive = employee.active !== false;
      return (!query || text.includes(query)) && (!department || employee.department === department) &&
        (status === 'all' || (status === 'active' && isActive) || (status === 'inactive' && !isActive));
    }).sort((a, b) => a.name.localeCompare(b.name));
  }

  function actionButton(label, className, icon, handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'icon-button ' + className;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.innerHTML = icon;
    button.addEventListener('click', handler);
    return button;
  }

  function textCell(text, className = '') {
    const cell = document.createElement('td');
    cell.textContent = text;
    if (className) cell.className = className;
    return cell;
  }

  function renderRows() {
    const shown = visibleEmployees();
    rows.replaceChildren();
    shown.forEach(employee => {
      const pay = totalsFor(employee);
      const row = document.createElement('tr');
      if (!employee.active) row.classList.add('inactive-row');
      const employeeCell = document.createElement('td');
      employeeCell.innerHTML = '<div class="employee-name"><span class="employee-avatar"></span><span class="employee-info"><strong></strong><span></span></span></div>';
      employeeCell.querySelector('.employee-avatar').textContent = initials(employee.name);
      employeeCell.querySelector('.employee-info strong').textContent = employee.name;
      employeeCell.querySelector('.employee-info span').textContent = employee.employeeId + (employee.role ? ' · ' + employee.role : '');
      const attendance = document.createElement('td');
      attendance.className = 'attendance-cell';
      attendance.innerHTML = '<strong></strong><span></span>';
      attendance.querySelector('strong').textContent = pay.daysPresent + ' / ' + pay.workingDays + ' days';
      attendance.querySelector('span').textContent = pay.overtimeHours + ' OT hours';
      const otBonus = document.createElement('td');
      otBonus.className = 'money';
      otBonus.innerHTML = '<strong></strong><span></span>';
      otBonus.querySelector('strong').textContent = money.format(pay.overtimePay);
      otBonus.querySelector('span').textContent = money.format(pay.bonus) + ' bonus';
      const payment = document.createElement('td');
      const status = document.createElement('button');
      status.type = 'button';
      status.className = 'status-pill ' + (pay.status === 'Paid' ? 'status-paid' : 'status-pending');
      status.textContent = !employee.active ? 'Inactive' : pay.status;
      status.disabled = !employee.active;
      status.title = employee.active ? 'Click to change payment status' : 'Reactivate this employee to manage payment';
      status.setAttribute('aria-label', employee.active ? 'Mark ' + employee.name + ' as ' + (pay.status === 'Paid' ? 'pending' : 'paid') : employee.name + ' is inactive');
      status.addEventListener('click', () => {
        const current = payrollFor(employee);
        savePeriodPay(employee, current, current.status === 'Paid' ? 'Pending' : 'Paid');
        if (saveEmployees()) render();
      });
      payment.append(status);
      const actions = document.createElement('td');
      const actionWrap = document.createElement('div');
      actionWrap.className = 'row-actions';
      actionWrap.append(actionButton('View payslip for ' + employee.name, '', '<svg viewBox="0 0 20 20"><path d="M5 3h7l3 3v11H5zM12 3v4h4M8 11h4M8 14h4"/></svg>', () => openPayslip(employee)));
      actionWrap.append(actionButton('Edit ' + employee.name, '', '<svg viewBox="0 0 20 20"><path d="m13.5 4.5 2 2M4 16l3.5-.7L16 6.8 13.2 4 4.7 12.5 4 16Z"/></svg>', () => openEditor(employee)));
      const activationLabel = employee.active ? 'Deactivate ' : 'Reactivate ';
      actionWrap.append(actionButton(activationLabel + employee.name, employee.active ? 'delete' : '', employee.active
        ? '<svg viewBox="0 0 20 20"><path d="M4 6h12M8 6V4h4v2m2 0-.7 10H6.7L6 6m2.5 3v4m3-4v4"/></svg>'
        : '<svg viewBox="0 0 20 20"><path d="M10 3v14M3 10h14"/></svg>', () => toggleEmployeeActive(employee)));
      row.append(
        employeeCell,
        textCell(employee.department, 'dept-cell'),
        attendance,
        textCell(money.format(pay.base), 'money'),
        textCell(money.format(pay.allowances), 'money'),
        otBonus,
        textCell(money.format(pay.deductions), 'money'),
        textCell(money.format(pay.gross), 'money'),
        textCell(money.format(pay.net), 'money net-pay'),
        payment
      );
      const actionCell = document.createElement('td');
      actionCell.append(actionWrap);
      row.append(actionCell);
      rows.append(row);
    });

    const activeCount = employees.filter(item => item.active !== false).length;
    const noEmployees = activeCount === 0 && $('#status-filter').value === 'active' && !$('#search').value && !$('#department-filter').value;
    const noMatches = shown.length === 0 && !noEmployees;
    const empty = $('#empty-state');
    empty.classList.toggle('visible', noEmployees || noMatches);
    empty.querySelector('h3').textContent = noEmployees ? 'No active employees' : 'No employees match';
    empty.querySelector('p').textContent = noEmployees
      ? 'Add an employee to begin maintaining this month’s payroll.'
      : 'Try another search or adjust the employee filters.';
    empty.querySelector('button').hidden = !noEmployees;
    $('#record-count').textContent = (shown.length === 1 ? '1 employee' : shown.length + ' employees') + (shown.length !== employees.length ? ' shown' : '');
    $('#period-caption').textContent = 'Salary breakdown for ' + periodLabel(currentPeriod());
    renderStats();
  }

  function renderStats() {
    const active = employees.filter(item => item.active !== false);
    const totals = active.map(employee => totalsFor(employee));
    const gross = totals.reduce((sum, pay) => sum + pay.gross, 0);
    const net = totals.reduce((sum, pay) => sum + pay.net, 0);
    const paid = totals.filter(pay => pay.status === 'Paid').length;
    $('#stat-employees').textContent = String(active.length);
    $('#stat-gross').textContent = money.format(gross);
    $('#stat-net').textContent = money.format(net);
    $('#stat-paid').textContent = paid + ' / ' + active.length;
    $('#stat-paid-foot').textContent = active.length ? (active.length - paid) + ' payment' + (active.length - paid === 1 ? '' : 's') + ' pending' : 'No payments recorded';
  }

  function render() {
    updateDepartmentFilter();
    renderRows();
  }

  function openEditor(employee = null) {
    form.reset();
    dialogError.hidden = true;
    $('#editing-id').value = employee?.key || '';
    $('#dialog-title').textContent = employee ? 'Edit employee' : 'Add employee';
    $('#employee-id').value = employee?.employeeId || '';
    $('#employee-id').readOnly = Boolean(employee);
    $('#employee-name').value = employee?.name || '';
    $('#employee-department').value = employee?.department || '';
    $('#employee-role').value = employee?.role || '';
    const pay = employee ? payrollFor(employee) : cleanPay();
    $('#base-salary').value = employee ? pay.base : '';
    $('#allowances').value = pay.allowances;
    $('#overtime-pay').value = pay.overtimePay;
    $('#bonus-pay').value = pay.bonus;
    $('#deductions').value = pay.deductions;
    $('#working-days').value = pay.workingDays;
    $('#days-present').value = pay.daysPresent;
    $('#overtime-hours').value = pay.overtimeHours;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    $('#employee-name').focus();
  }

  function toggleEmployeeActive(employee) {
    employee.active = employee.active === false;
    if (saveEmployees()) render();
  }

  function saveEmployee(event) {
    event.preventDefault();
    dialogError.hidden = true;
    if (!form.reportValidity()) return;
    const employeeId = $('#employee-id').value.trim();
    const name = $('#employee-name').value.trim();
    const department = $('#employee-department').value.trim();
    const role = $('#employee-role').value.trim();
    const pay = {
      base: Number($('#base-salary').value),
      allowances: Number($('#allowances').value || 0),
      overtimePay: Number($('#overtime-pay').value || 0),
      bonus: Number($('#bonus-pay').value || 0),
      deductions: Number($('#deductions').value || 0),
      daysPresent: Number($('#days-present').value || 0),
      workingDays: Number($('#working-days').value || 0),
      overtimeHours: Number($('#overtime-hours').value || 0)
    };
    const editingKey = $('#editing-id').value;
    const duplicate = employees.some(item => item.employeeId.toLocaleLowerCase() === employeeId.toLocaleLowerCase() && item.key !== editingKey);
    if (duplicate) {
      dialogError.textContent = 'That employee ID is already in use. Enter a unique ID.';
      dialogError.hidden = false;
      return;
    }
    if (![pay.base, pay.allowances, pay.overtimePay, pay.bonus, pay.deductions, pay.daysPresent, pay.workingDays, pay.overtimeHours].every(Number.isFinite) ||
        pay.base < 0 || pay.allowances < 0 || pay.overtimePay < 0 || pay.bonus < 0 || pay.deductions < 0 || pay.overtimeHours < 0 ||
        pay.workingDays < 0 || pay.workingDays > 31 || pay.daysPresent < 0 || pay.daysPresent > pay.workingDays || !Number.isInteger(pay.daysPresent) || !Number.isInteger(pay.workingDays)) {
      dialogError.textContent = 'Check salary amounts and attendance. Days present must be a whole number no greater than working days.';
      dialogError.hidden = false;
      return;
    }
    const gross = pay.base + pay.allowances + pay.overtimePay + pay.bonus;
    if (pay.deductions > gross) {
      dialogError.textContent = 'Deductions cannot exceed the total earnings for this pay period.';
      dialogError.hidden = false;
      return;
    }
    let employee = employees.find(item => item.key === editingKey);
    if (employee) {
      const oldStatus = payrollFor(employee).status;
      Object.assign(employee, { name, department, role, monthly: { ...pay } });
      savePeriodPay(employee, pay, oldStatus);
    } else {
      employee = {
        key: Date.now() + '-' + Math.random().toString(36).slice(2, 8),
        employeeId, name, department, role, active: true, monthly: { ...pay }, payroll: {}
      };
      savePeriodPay(employee, pay, 'Pending');
      employees.push(employee);
    }
    if (saveEmployees()) {
      dialog.close();
      render();
    }
  }

  function addSlipRow(label, value, isDeduction = false) {
    const line = document.createElement('div');
    line.className = 'slip-line' + (isDeduction ? ' deduction-line' : '');
    const labelNode = document.createElement('span');
    const valueNode = document.createElement('strong');
    labelNode.textContent = label;
    valueNode.textContent = (isDeduction ? '− ' : '') + (typeof value === 'number' ? money.format(value) : value);
    line.append(labelNode, valueNode);
    $('#slip-breakdown').append(line);
  }

  function openPayslip(employee) {
    const pay = totalsFor(employee);
    $('#slip-period').textContent = periodLabel(currentPeriod());
    $('#slip-name').textContent = employee.name;
    $('#slip-designation').textContent = [employee.role, employee.department].filter(Boolean).join(' · ');
    $('#slip-id').textContent = 'Employee ID: ' + employee.employeeId;
    $('#slip-breakdown').replaceChildren();
    addSlipRow('Basic pay', pay.base);
    addSlipRow('Allowances', pay.allowances);
    addSlipRow('Overtime pay (' + pay.overtimeHours + ' hours)', pay.overtimePay);
    addSlipRow('Bonus', pay.bonus);
    addSlipRow('Gross pay', pay.gross);
    addSlipRow('Deductions', pay.deductions, true);
    addSlipRow('Attendance', pay.daysPresent + ' of ' + pay.workingDays + ' days');
    $('#slip-net').textContent = money.format(pay.net);
    const payslipDialog = $('#payslip-dialog');
    if (typeof payslipDialog.showModal === 'function') payslipDialog.showModal();
    else payslipDialog.setAttribute('open', '');
  }

  function openReport() {
    const active = employees.filter(employee => employee.active !== false);
    const report = active.map(employee => ({ employee, pay: totalsFor(employee) }));
    $('#report-period').textContent = periodLabel(currentPeriod());
    $('#report-employees').textContent = String(report.length);
    $('#report-gross').textContent = money.format(report.reduce((sum, item) => sum + item.pay.gross, 0));
    $('#report-deductions').textContent = money.format(report.reduce((sum, item) => sum + item.pay.deductions, 0));
    $('#report-net').textContent = money.format(report.reduce((sum, item) => sum + item.pay.net, 0));
    const body = $('#report-rows');
    body.replaceChildren();
    report.forEach(({ employee, pay }) => {
      const row = document.createElement('tr');
      [employee.name, money.format(pay.gross), money.format(pay.deductions), money.format(pay.net), pay.status].forEach(value => {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.append(cell);
      });
      body.append(row);
    });
    const reportDialog = $('#report-dialog');
    if (typeof reportDialog.showModal === 'function') reportDialog.showModal();
    else reportDialog.setAttribute('open', '');
  }

  function exportCsv() {
    const period = currentPeriod();
    const columns = ['Employee ID', 'Employee Name', 'Department', 'Designation', 'Pay Period', 'Days Present', 'Working Days', 'Overtime Hours', 'Basic Pay (INR)', 'Allowances (INR)', 'Overtime Pay (INR)', 'Bonus (INR)', 'Deductions (INR)', 'Gross Pay (INR)', 'Net Pay (INR)', 'Payment Status', 'Active'];
    const quote = value => '"' + String(value ?? '').replace(/"/g, '""') + '"';
    const data = employees.filter(employee => employee.active !== false).map(employee => {
      const pay = totalsFor(employee, period);
      return [employee.employeeId, employee.name, employee.department, employee.role, period, pay.daysPresent, pay.workingDays, pay.overtimeHours, pay.base.toFixed(2), pay.allowances.toFixed(2), pay.overtimePay.toFixed(2), pay.bonus.toFixed(2), pay.deductions.toFixed(2), pay.gross.toFixed(2), pay.net.toFixed(2), pay.status, employee.active !== false];
    });
    const csv = [columns, ...data].map(row => row.map(quote).join(',')).join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'payroll-' + period + '.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  $('#add-employee').addEventListener('click', () => openEditor());
  $('#empty-add').addEventListener('click', () => openEditor());
  $('#close-dialog').addEventListener('click', () => dialog.close());
  $('#cancel-dialog').addEventListener('click', () => dialog.close());
  form.addEventListener('submit', saveEmployee);
  $('#search').addEventListener('input', renderRows);
  $('#department-filter').addEventListener('change', renderRows);
  $('#status-filter').addEventListener('change', renderRows);
  periodInput.addEventListener('change', renderRows);
  $('#export-csv').addEventListener('click', exportCsv);
  $('#view-report').addEventListener('click', openReport);
  $('#close-payslip').addEventListener('click', () => $('#payslip-dialog').close());
  $('#cancel-payslip').addEventListener('click', () => $('#payslip-dialog').close());
  $('#print-payslip').addEventListener('click', () => window.print());
  $('#close-report').addEventListener('click', () => $('#report-dialog').close());
  $('#close-report-action').addEventListener('click', () => $('#report-dialog').close());
  $('#export-report').addEventListener('click', exportCsv);
  render();
})();
