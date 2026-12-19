// dimev3MenuConfig.js
//
// Sidebar menu for the "dimev3" app. Extended by clone-module.js: modules you
// confirm are added below, grouped by the first word of their table name
// (fuel_stations, fuel_pumps -> "Fuel"). Modules already here are never duplicated,
// and the file is copied to _recycled/ before any change - so reorder, rename,
// regroup, add dashboards or quick actions and set `roles` freely.
// Your own grouping: app/<app>/AppRoutes/menuGroups.txt  ("Sales = fuel_sales, sales_orders").

// Devices and Clients can be added / managed / imported from the menu; every other data set is view-only here.
const path = (p) => (routes) => `${routes.dimev3}/${p}`;
const item = (label, p) => ({ label, href: path(p), roles: [] });
const view = (label, module) => item(label, `${module}/list?setgv=table`);
const link = (label, icon, p) => ({ type: "link", label, icon: `fa ${icon}`, href: path(p), roles: [] });
const viewLink = (label, icon, module) => link(label, icon, `${module}/list?setgv=table`);
const group = (label, icon, items) => ({ type: "submenu", label, icon: `fa ${icon}`, roles: [], items });

export const dimev3SidebarConfig = [

  link("Dashboard", "fa-dashboard", "dashboard/main"),

  // Billing flow: device -> client -> loan -> allocate -> payment -> lock -> notify
  group("Devices", "fa-mobile", [
    item("New Device", "deviceslist/profile"),
    view("Device List", "deviceslist"),
    item("Manage Devices", "deviceslist/list?setgv=sheet"),
    item("Import Devices", "deviceslist/import"),
  ]),
  group("Clients", "fa-users", [
    item("New Client", "clients/profile"),
    view("Client List", "clients"),
    item("Manage Clients", "clients/list?setgv=sheet"),
    item("Import Clients", "clients/import"),
  ]),
  group("Agents", "fa-user-secret", [
    item("New Agent", "agents/profile"),
    view("Agent List", "agents"),
    item("Manage Agents", "agents/list?setgv=sheet"),
    item("Import Agents", "agents/import"),
  ]),
  group("Loans", "fa-money", [view("Loan List", "loans"), view("Loan Plans", "loansplans")]),
  viewLink("Applications", "fa-inbox", "applications"),
  viewLink("Issued Devices", "fa-exchange", "devicesallocations"),
  viewLink("Payments", "fa-credit-card", "loansrepayments"),
  viewLink("M-Pesa Transactions", "fa-mobile", "transactions"),
  group("Notifications", "fa-bell", [view("Reminders", "remindershistory"), view("Templates", "reminderstemplates")]),

  // ============================================================
  // REPORTS  (added by gen-report.js)
  // ============================================================

  {
    type: "submenu",
    label: "Reports",
    icon: "fa fa-bar-chart",
    roles: [],
    items: [

      {
        label: "Client Records",
        href: (routes) => `${routes.dimev3}/reports/clientrecords`,
        roles: []
      },
      {
        type: "submenu",
        label: "Loans",
        roles: [],
        items: [
          {
            label: "Loans Performance",
            href: (routes) => `${routes.dimev3}/reports/loans/loans/list`,
            roles: []
          },
          {
            label: "Monthly Loan Analysis",
            href: (routes) => `${routes.dimev3}/reports/loans/monthlyloans/list`,
            roles: []
          },
          {
            label: "Lending Growth Forecast",
            href: (routes) => `${routes.dimev3}/reports/loans/lendingforecast/list`,
            roles: []
          }
          // gen-report:group:loans:end
        ]
      },
      {
        type: "submenu",
        label: "Devices",
        roles: [],
        items: [
          {
            label: "Issued Devices",
            href: (routes) => `${routes.dimev3}/reports/devices/allocations/list`,
            roles: []
          },
          {
            label: "Device Model and Loan Analysis",
            href: (routes) => `${routes.dimev3}/reports/devices/devicemodels/list`,
            roles: []
          }
          // gen-report:group:devices:end
        ]
      },
      {
        type: "submenu",
        label: "Repayments",
        roles: [],
        items: [
          {
            label: "Repayment History",
            href: (routes) => `${routes.dimev3}/reports/repayments/repayments/list`,
            roles: []
          },
          {
            label: "Repayments by Loan",
            href: (routes) => `${routes.dimev3}/reports/repayments/repaymentbyloan/list`,
            roles: []
          }
          // gen-report:group:repayments:end
        ]
      },
      {
        type: "submenu",
        label: "Clients",
        roles: [],
        items: [
          {
            label: "Client Repayment Analysis",
            href: (routes) => `${routes.dimev3}/reports/clients/clientrepayments/list`,
            roles: []
          }
          // gen-report:group:clients:end
        ]
      }
      // gen-report:reports:end

    ]
  },

  group("Settings", "fa-cog", [
    item("Business Profile", "branding"),
    view("Lock Logs", "paytriggerlogs"),
    view("Lock Settings", "paytriggersettings"),
    view("Payment Settings", "paymentsettings"),
    view("System Logs", "systemlogs"),
    view("System Settings", "systemsettings"),
  ]),
];
