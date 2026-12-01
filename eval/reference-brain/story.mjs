// The story of the reference brain (CC-424, decision 0118 §3). Every name, company, address and figure is made up.
// One person, Sam Ortiz, runs a small software studio (Northlight Studio) and has a life beside it.
// The three client-side projects Harbor, Orbit and Quill are the ones of eval/memory-0.12's world, unchanged in name.
//
// Keys are "<kind>:<slug>"; "@<key>" is a reference. A day is an offset from the anchor day (0 = the day of the reset).

export const OWNER = "Sam Ortiz";

export const ORGS = [
  ["org:northlight", "Northlight Studio", "Employer", "Sam's own software studio: three people and two freelancers.", "https://northlight.example"],
  ["org:velmor", "Velmor Freight", "Client", "Freight company; client for the Harbor booking platform.", "https://velmor.example"],
  ["org:tandrel", "Tandrel Health", "Client", "Clinic group; client for the Orbit patient app.", "https://tandrel.example"],
  ["org:kessel", "Kessel Logistics", "Prospect", "Regional carrier that asked for a proposal after seeing Harbor.", "https://kessel.example"],
  ["org:brightwell", "Brightwell Dental", "Prospect", "Dental practice with four chairs; wants online booking.", null],
  ["org:pinecrest", "Pinecrest Hosting", "Supplier", "Hosting reseller the studio buys its Hetzner servers through.", "https://pinecrest.example"],
  ["org:ardent", "Ardent Type Foundry", "Supplier", "Licenses the typefaces used on the studio site and in Quill.", "https://ardent.example"],
  ["org:okafor-lindqvist", "Okafor & Lindqvist Accounting", "Supplier", "The studio's accountants; also file Sam's personal tax return.", null],
  ["org:riverside", "Riverside Makers", "Partner", "Community workshop where Sam volunteers and teaches a winter course.", "https://riversidemakers.example"],
  ["org:halden", "Halden Design Collective", "Partner", "Design partner the studio brings in for brand work.", "https://halden.example"],
  ["org:marlow", "Marlow Property Management", "Other", "Manages the building Sam's flat is in.", null],
  ["org:fennick", "Fennick Insurance", "Other", "Broker for the studio's liability cover and Sam's home insurance.", null],
  ["org:summit", "Summit Physio", "Other", "Physiotherapy practice Sam goes to for a knee injury.", null],
  ["org:castellan", "Castellan Media", "Client", "Former client; the archive handover closed the account.", null, { archived: true }],
  // Planted duplicate: the same client entered a second time, misspelt, from a forwarded email.
  ["org:velmor-dup", "Velmor Frieght", "Client", "Freight company (entered from a forwarded email).", null],
];

// Aliases the person notes carry (schema.md §5 `aliases`). "the accountant" is shared by two people on purpose (Sam
// calls both partners of Okafor & Lindqvist that): a Waiting On line that names it matches two people, so the brain
// guesses neither (CC-426, for CC-434's scenario).
export const ALIASES = { "per:hugo": ["the accountant"], "per:adaeze": ["the accountant"] };

// [key, name, role, org, lifecycle, summary]
export const PEOPLE = [
  ["per:dana", "Dana Whitlock", "Operations lead", "org:velmor", "Reviewed", "Runs depot operations at Velmor; says Harbor goes live in April."],
  ["per:marcus", "Marcus Oyelaran", "Sales contact", "org:velmor", "Reviewed", "Sold the Harbor contract inside Velmor; still says March for go-live."],
  ["per:ingrid", "Ingrid Solheim", "Data protection officer", "org:velmor", "Reviewed", "Requires booking data to stay in Germany."],
  ["per:tobias", "Tobias Renner", "Depot manager, Hamburg", "org:velmor", "Draft", "Runs the pilot depot for Harbor."],
  ["per:priya", "Priya Raman", "IT lead", "org:velmor", "Reviewed", "Owns Velmor's single sign-on and the depot tablets."],
  ["per:priya-dup", "Priya Rahman", "IT", "org:velmor-dup", "Draft", "Mentioned in a forwarded email about tablet logins."],
  ["per:helena", "Helena Voss", "Clinic director", "org:tandrel", "Reviewed", "Wants offline mode in Orbit's first release."],
  ["per:jonas", "Jonas Aldecott", "Product owner", "org:tandrel", "Reviewed", "Moved offline mode to the second release."],
  ["per:jonas-dup", "J. Aldecott", "", null, "Draft", "Named in a chat export; probably Jonas Aldecott of Tandrel."],
  ["per:mirela", "Mirela Constantin", "Head nurse", "org:tandrel", "Draft", "Tests Orbit with the reception team."],
  ["per:dev", "Dev Malhotra", "IT contractor", "org:tandrel", "Reviewed", "Maintains Tandrel's appointment system."],
  ["per:rafael", "Rafael Quintero", "Chief operating officer", "org:kessel", "Reviewed", "Asked for the Kessel proposal."],
  ["per:annika", "Annika Berglund", "Procurement", "org:kessel", "Draft", "Needs three references before Kessel can sign."],
  ["per:simone", "Simone Achterberg", "Owner and dentist", "org:brightwell", "Reviewed", "Wants patients to book online without phoning."],
  ["per:luca", "Luca Ferrand", "Practice manager", "org:brightwell", "Draft", "Keeps the paper diary at Brightwell."],
  ["per:noor", "Noor El-Amin", "Designer", "org:northlight", "Reviewed", "Designs Harbor's driver screens and the studio site."],
  ["per:felix", "Felix Brandt", "Developer", "org:northlight", "Reviewed", "Builds harbor-api and looks after the servers."],
  ["per:yuki", "Yuki Tanabe", "Freelance developer", "org:northlight", "Reviewed", "Builds the Orbit app three days a week."],
  ["per:carmen", "Carmen Ibarra", "Bookkeeper, part-time", "org:northlight", "Reviewed", "Keeps the studio's books and chases invoices."],
  ["per:otto", "Otto Lindahl", "Account manager", "org:pinecrest", "Draft", "Quotes and renews the studio's servers."],
  ["per:beatrix", "Beatrix Moreau", "Licensing", "org:ardent", "Draft", "Handles the web licence for the studio typeface."],
  ["per:hugo", "Hugo Lindqvist", "Accountant", "org:okafor-lindqvist", "Reviewed", "Prepares the studio's annual accounts."],
  ["per:adaeze", "Adaeze Okafor", "Tax advisor", "org:okafor-lindqvist", "Reviewed", "Files Sam's personal tax return."],
  ["per:gwen", "Gwen Halloran", "Coordinator", "org:riverside", "Reviewed", "Schedules the courses at Riverside Makers."],
  ["per:idris", "Idris Bello", "Workshop lead", "org:riverside", "Draft", "Looks after the tools and the safety briefing."],
  ["per:tamsin", "Tamsin Wray", "Volunteer", "org:riverside", "Draft", "Helps on Saturday sessions."],
  ["per:corin", "Corin Vasquez", "Partner, brand design", "org:halden", "Reviewed", "Leads the studio site's visual refresh."],
  ["per:elif", "Elif Demirtas", "Strategist", "org:halden", "Draft", "Wrote the positioning notes for the studio site."],
  ["per:petra", "Petra Novak", "Property manager", "org:marlow", "Reviewed", "Approves building work in the flat."],
  ["per:leon", "Leon Hartley", "Broker", "org:fennick", "Draft", "Renews the liability policy each January."],
  ["per:ines", "Ines Farrow", "Physiotherapist", "org:summit", "Reviewed", "Treats Sam's knee; set the return-to-running plan."],
  ["per:wendell", "Wendell Park", "Former editor", "org:castellan", "Archived", "Sam's contact at Castellan until the handover."],
  ["per:rosa", "Rosa Ortiz", "Sister", null, "Reviewed", "Shares the cost of their parents' anniversary trip."],
  ["per:bram", "Bram Keller", "Kitchen fitter", null, "Reviewed", "Fits the new kitchen; quoted in two versions."],
  ["per:sofia", "Sofia Lund", "Running coach", null, "Draft", "Wrote the half marathon plan."],
  ["per:theo", "Theo Marsh", "Neighbour", null, "Draft", "Complained about drilling before nine."],
  ["per:kai", "Kai Okonkwo", "Developer, candidate", null, "Draft", "Applied for the second developer role."],
  // Planted dispute: two inputs disagree on when this candidate can start.
  ["per:lena", "Lena Fischer", "Developer, candidate", null, "Disputed", "Candidate for the second developer role; her start date is stated two ways."],
  ["per:greta", "Greta Sandoval", "Depot manager, Bremen", "org:velmor", "Draft", "Runs the second depot to get Harbor after the pilot."],
  ["per:omar", "Omar Haddad", "Finance", "org:velmor", "Reviewed", "Approves Velmor's invoices on the first working day."],
  ["per:nadia", "Nadia Petrenko", "Receptionist", "org:tandrel", "Draft", "Took part in Orbit's test morning."],
  ["per:silas", "Silas Brook", "Warehouse lead", "org:kessel", "Draft", "Knows how Kessel's docks are scheduled today."],
  ["per:mina", "Mina Castell", "Electrician", null, "Reviewed", "Inspects the kitchen wiring."],
  ["per:arthur", "Arthur Ortiz", "Father", null, "Archived", "Named in old notes about the anniversary trip."],
  ["per:no-detail", "Marek", "", null, "Draft", ""],
];

export const DOMAINS = [
  ["dom:studio", "Studio", "Northlight Studio: client work, running the studio and finding the next client.", "org:northlight"],
  ["dom:personal", "Personal", "Home, health and money.", null],
  ["dom:community", "Community", "Volunteering and teaching at Riverside Makers.", "org:riverside"],
  ["dom:old-agency", "Castellan years", "The contract years at Castellan Media, kept for reference.", "org:castellan", { archived: true }],
];

const CONNECTED = { Workflow: "Connected", "Work type": "Software", "Logging level": "Full durable record", "Log artifacts": ["Briefs", "Plans", "Specifications", "Decisions", "Final deliverables"] };
// [key, name, domain, summary, extra props]
export const AREAS = [
  ["area:client-work", "Client work", "dom:studio", "Paid projects the studio builds for clients.", CONNECTED],
  ["area:studio-ops", "Studio operations", "dom:studio", "Running the studio itself: tools, site, money and people.", { Workflow: "Standard", "Work type": "General", "Logging level": "Tasks + final outputs", "Log artifacts": ["Decisions", "Final deliverables"] }],
  ["area:pipeline", "Sales and pipeline", "dom:studio", "Proposals and first conversations with possible clients.", { Workflow: "Standard", "Work type": "General", "Logging level": "Tasks only" }],
  ["area:home", "Home", "dom:personal", "The flat, its repairs and the kitchen.", { Workflow: "Standard" }],
  ["area:health", "Health", "dom:personal", "Running, the knee and check-ups.", {}],
  ["area:finances", "Finances", "dom:personal", "Tax, pension and insurance.", { Workflow: "Standard", "Work type": "General", "Logging level": "Custom", "Log artifacts": ["Plans"] }],
  ["area:makers", "Makers workshop", "dom:community", "Courses and Saturday sessions at Riverside Makers.", {}],
  // Planted gap: an Area with no Domain.
  ["area:reading", "Reading and courses", null, "Books and courses Sam means to get to.", {}],
  ["area:teaching", "Freelance teaching", "dom:old-agency", "Evening classes Sam stopped giving in 2025.", { archived: true }],
];

// [key, name, area, status, deadlineOffset, summary, why, extra]
export const GOALS = [
  ["goal:two-retainers", "Two clients on a monthly retainer", "area:client-work", "Active", 75, "Velmor and Tandrel both on a support retainer after their launches.", "Retainers pay the fixed costs, so new projects can be chosen, not needed."],
  ["goal:studio-site", "A studio site that brings one enquiry a month", "area:studio-ops", "Active", -12, "Relaunch the site with case studies of Harbor and Orbit.", "Every client so far came by word of mouth."],
  ["goal:second-dev", "Hire a second developer", "area:studio-ops", "Not Started", 120, "A permanent developer beside Felix.", "Felix is the only one who can deploy Harbor."],
  ["goal:pipeline", "Three proposals out by the end of the quarter", "area:pipeline", "Active", 31, "Kessel, Brightwell and one more.", "Harbor ends in spring and nothing is signed after it."],
  ["goal:half-marathon", "Run the spring half marathon", "area:health", "Active", 96, "Finish the half marathon without the knee flaring up.", "A date in the calendar keeps the physio exercises going."],
  ["goal:emergency-fund", "Six months of costs set aside", "area:finances", "Achieved", -40, "The savings account covers six months.", "The studio's income is uneven."],
  ["goal:kitchen", "A finished kitchen before the summer", "area:home", "Active", null, "New units, worktop and wiring.", "The old wiring failed its inspection."],
  ["goal:teach-course", "Teach the winter course twice", "area:makers", "Dropped", -60, "Run the beginners' course in two terms.", "Gwen asked for a second term.", { archived: true }],
  // Planted gap: a goal with no Area, no Why and no key results.
  ["goal:write-more", "Write more", null, "Not Started", null, "", ""],
];

// [goal, name, kind, start, current, target, unit, done, dueOffset]
export const KEY_RESULTS = [
  ["goal:two-retainers", "Velmor signs the support retainer", "Milestone", null, null, null, "", true, -20],
  ["goal:two-retainers", "Tandrel signs the support retainer", "Milestone", null, null, null, "", false, 60],
  ["goal:two-retainers", "Retainer hours billed per month", "Number", 0, 12, 24, "hours", false, 75],
  ["goal:studio-site", "Case studies published", "Number", 0, 1, 2, "case studies", false, -12],
  ["goal:studio-site", "Enquiries through the site per month", "Number", 0, 0, 1, "enquiries", false, 30],
  ["goal:studio-site", "New site live", "Milestone", null, null, null, "", false, -12],
  ["goal:second-dev", "Job description agreed", "Milestone", null, null, null, "", false, 20],
  ["goal:second-dev", "Candidates interviewed", "Number", 0, 2, 5, "candidates", false, 90],
  ["goal:pipeline", "Proposals sent", "Number", 0, 1, 3, "proposals", false, 31],
  ["goal:pipeline", "First calls held", "Number", 2, 6, 6, "calls", false, 10],
  ["goal:half-marathon", "Longest run", "Number", 5, 14, 21, "km", false, 80],
  ["goal:half-marathon", "Weeks with all three runs done", "Number", 0, 7, 16, "weeks", false, 96],
  ["goal:half-marathon", "Physio signs off the knee", "Milestone", null, null, null, "", true, -30],
  ["goal:emergency-fund", "Months of costs saved", "Number", 2, 6, 6, "months", false, -40],
  ["goal:emergency-fund", "Standing order set up", "Milestone", null, null, null, "", true, -200],
  ["goal:kitchen", "Units fitted", "Milestone", null, null, null, "", false, 45],
  ["goal:kitchen", "Budget spent", "Number", 0, 9400, 14000, "EUR", false, null],
  ["goal:teach-course", "Terms taught", "Number", 0, 1, 2, "terms", false, -60],
  // Edge cases for the Progress formula: target equals start, current above target, no numbers, no goal.
  ["goal:pipeline", "Clients lost", "Number", 0, 0, 0, "clients", false, null],
  ["goal:half-marathon", "Stretching sessions", "Number", 0, 30, 20, "sessions", false, null],
  ["goal:kitchen", "Worktop chosen", "Number", null, null, null, "", false, null],
  [null, "Newsletter subscribers", "Number", 310, 402, 500, "subscribers", false, 120],
];

// A project: its row, the tasks, meetings, captures and documents the generators spread over every state.
// topics: [subject, gist, decided, open] feed minutes and documents.
export const PROJECTS = [
  {
    key: "prj:harbor", name: "Harbor booking platform", area: "area:client-work", status: "Active", priority: "High", dates: [-150, 110], goal: "goal:two-retainers", client: "org:velmor",
    people: ["per:dana", "per:marcus", "per:ingrid", "per:tobias", "per:priya", "per:felix", "per:noor"], settings: CONNECTED,
    summary: "Loading-bay booking platform for Velmor Freight's depots.", facts: {},
    tasks: ["Write the bay-locking test for double bookings", "Move the staging database to Hetzner", "Agree the go-live month with Dana and Marcus", "Draft the driver onboarding screens", "Set up single sign-on with Velmor's directory", "Load test the booking endpoint at 200 requests a second", "Write the data-residency note for Ingrid", "Order ten tablets for the Hamburg pilot", "Fix the timezone bug in recurring bookings", "Prepare the pilot training session for depot staff", "Send Velmor the March invoice", "Document the rollback steps for a failed deploy"],
    meetings: ["Harbor weekly with Velmor", "Harbor infrastructure review", "Harbor pilot planning, Hamburg depot", "Harbor pricing call"],
    topics: [["Go-live month", "Velmor's operations and sales sides name different months for go-live.", "the pilot depot starts four weeks before go-live", "whether go-live is March or April"], ["Hosting", "Hosting moved from Fly.io to Hetzner so booking data stays in Germany.", "all environments run in Falkenstein", "who pays the migration days"], ["Tablets", "Depot staff will use shared tablets at the gate.", "ten tablets for the Hamburg pilot", "whether drivers may use their own phones"]],
    docs: ["Harbor data-residency note", "Harbor pilot plan", "Harbor go-live checklist"], captures: ["Idea: show bay status on a wall screen", "Forwarded: Velmor's tablet login problem", "Voice note after the depot visit"],
  },
  {
    key: "prj:orbit", name: "Orbit patient app", area: "area:client-work", status: "Active", priority: "High", dates: [-140, 60], goal: "goal:two-retainers", client: "org:tandrel",
    people: ["per:helena", "per:jonas", "per:mirela", "per:dev", "per:yuki"], settings: { ...CONNECTED, "Logging level": "Tasks + final outputs", "Log artifacts": ["Specifications", "Final deliverables"] },
    summary: "Appointment app for Tandrel Health's patients.", facts: { budget: "45000 EUR" },
    tasks: ["Build the appointment reschedule flow", "Settle offline mode with Helena and Jonas", "Submit the iOS build for review", "Write the privacy text for the app stores", "Connect to Tandrel's appointment system in staging", "Test the reminder notifications on Android", "Send the revised budget to Helena", "Run the reception team's test morning", "Translate the booking screens into German", "Fix the crash when a clinic has no free slots"],
    meetings: ["Orbit scope call", "Orbit test morning with reception", "Orbit budget review"],
    topics: [["Offline mode", "The product owner moved offline mode to the second release; the clinic director had asked for the first.", "the first release ships without offline booking", "whether Helena accepts the move"], ["Budget", "The budget rose from 40000 to 45000 EUR after the integration estimate.", "the budget is 45000 EUR", "whether translation is inside the budget"], ["Reminders", "Patients get a reminder the day before an appointment.", "reminders go out at 18:00 the day before", "whether SMS is needed beside push"]],
    docs: ["Orbit release plan", "Orbit integration notes"], captures: ["Screenshot: the clinic's current booking form", "Email from Jonas about release dates", "Note: what reception said on the test morning"],
  },
  {
    key: "prj:quill", name: "Quill newsletter tool", area: "area:studio-ops", status: "Active", priority: "Medium", dates: [-200, 30], goal: null, client: null, people: ["per:felix", "per:noor"], settings: { Workflow: "Standard", "Work type": "Software", "Logging level": "Tasks only" },
    summary: "The studio's own tool for writing and sending its newsletter.", facts: {},
    tasks: ["Add an unsubscribe page", "Move the last templates off Postmark", "Write the December issue", "Add bounce handling for SES", "Import the old subscriber list", "Schedule sending for Tuesday mornings", "Add a preview for mobile mail apps", "Clean up subscribers who never opened"],
    meetings: ["Quill email delivery review", "Quill planning"],
    topics: [["Sending", "Postmark's price tripled, so Quill sends through Amazon SES.", "newsletters go through SES", "whether the sandbox limit is lifted in time"], ["Schedule", "The newsletter goes out monthly.", "issues go out on the first Tuesday", "whether to add a mid-month note"]],
    docs: ["Quill sending setup"], captures: ["Note: subject lines that worked"],
  },
  {
    key: "prj:studio-site", name: "Studio site refresh", area: "area:studio-ops", status: "On Hold", priority: "Low", dates: [-90, -12], goal: "goal:studio-site", client: null, people: ["per:noor", "per:corin", "per:elif", "per:beatrix"], settings: {},
    summary: "A new studio site with case studies of Harbor and Orbit.", facts: { typeface: "licensed from Ardent", waits_for: "the end of Harbor's pilot" },
    tasks: ["Write the Harbor case study", "Write the Orbit case study", "Choose between the two homepage layouts", "Renew the web licence for the typeface", "Collect three client quotes", "Set up Plausible on the new site", "Photograph the studio"],
    meetings: ["Site refresh kickoff with Halden", "Site refresh: homepage review"],
    topics: [["Positioning", "The site should say what the studio builds in one line.", "the line is \"booking systems for people who work on their feet\"", "whether to name clients on the homepage"], ["Case studies", "Two case studies carry the site.", "Harbor and Orbit are the two case studies", "whether Velmor allows its name"]],
    docs: ["Studio site positioning notes"], captures: ["Link: a studio site Corin likes", "Email from Beatrix about the web licence"],
  },
  {
    key: "prj:kessel", name: "Kessel proposal", area: "area:pipeline", status: "Planned", priority: "High", dates: [-10, 21], goal: "goal:pipeline", client: "org:kessel", people: ["per:rafael", "per:annika"], settings: {},
    summary: "A proposal for a dock scheduling system at Kessel Logistics.", facts: { references_needed: "three, before signing" },
    tasks: ["Write the Kessel proposal", "Ask Dana to be a reference for Kessel", "Estimate the dock scheduling work in weeks", "Send Annika the three references", "Book the proposal walkthrough with Rafael"],
    meetings: ["Kessel first call", "Kessel proposal walkthrough"],
    topics: [["Scope", "Kessel wants dock scheduling for two warehouses.", "the proposal covers two warehouses", "whether their ERP has an API"], ["References", "Procurement needs three references.", "Velmor is the first reference", "who the other two are"]],
    docs: ["Kessel proposal draft"], captures: ["Email from Rafael asking for a proposal", "File: Kessel warehouse floor plans"],
  },
  {
    key: "prj:brightwell", name: "Brightwell discovery", area: "area:pipeline", status: "Planned", priority: "Medium", dates: null, goal: "goal:pipeline", client: "org:brightwell", people: ["per:simone", "per:luca"], settings: { Workflow: "Standard", "Work type": "General", "Logging level": "Custom", "Log artifacts": ["Briefs"] },
    summary: "Find out whether Brightwell Dental needs its own booking system or a product.", facts: {},
    tasks: ["Visit the practice and watch a morning at reception", "Compare three off-the-shelf booking products", "Write the discovery summary for Simone"],
    meetings: ["Brightwell first conversation"], topics: [["Need", "Brightwell books by phone into a paper diary.", "a visit comes before any proposal", "whether a product would do"]], docs: ["Brightwell visit notes"], captures: ["Note from the phone call with Simone"],
  },
  {
    key: "prj:bookkeeping", name: "Bookkeeping migration", area: "area:studio-ops", status: "Active", priority: "Medium", dates: [-45, 15], goal: null, client: null, people: ["per:carmen", "per:hugo"], settings: { Workflow: "Standard", "Work type": "General", "Logging level": "Tasks + final outputs", "Log artifacts": ["Final deliverables"] },
    summary: "Move the studio's books from spreadsheets to an accounting tool.", facts: { cut_over: "the first of the month", opening_balances: "from Hugo" },
    tasks: ["Export the 2026 invoices from the spreadsheet", "Get the opening balances from Hugo", "Connect the bank feed", "Check October against the old spreadsheet", "Show Carmen the recurring invoices", "Archive the old spreadsheets"],
    meetings: ["Bookkeeping cut-over plan"], topics: [["Cut-over", "The books move at the start of a month so no month is split.", "cut-over is on the first of next month", "whether 2025 is imported too"]], docs: ["Bookkeeping cut-over checklist"], captures: ["File: chart of accounts from Hugo", "Email from Carmen: October does not match"],
  },
  {
    key: "prj:hiring", name: "Hiring a second developer", area: "area:studio-ops", status: "On Hold", priority: "Medium", dates: [-30, 120], goal: "goal:second-dev", client: null, people: ["per:felix", "per:kai", "per:lena"], settings: {},
    summary: "Find a permanent developer beside Felix.", facts: { candidates: "two so far", waits_for: "a signed retainer" },
    tasks: ["Write the job description", "Reply to Kai's application", "Clear up Lena's start date", "Decide the salary range", "Plan a paid trial day"],
    meetings: ["Interview: Kai Okonkwo", "Interview: Lena Fischer"], topics: [["Start date", "Lena's start date is stated two ways.", "a trial day comes before an offer", "whether Lena can start in February or in April"]], docs: ["Developer role description"], captures: ["Email: Lena's notice period"],
  },
  {
    key: "prj:kitchen", name: "Kitchen renovation", area: "area:home", status: "Active", priority: "High", dates: [-35, 45], goal: "goal:kitchen", client: null, people: ["per:bram", "per:petra", "per:theo"], settings: {},
    summary: "New units, worktop and wiring in the flat's kitchen.", facts: { budget: "14000 EUR", drilling: "only after nine" },
    tasks: ["Confirm which of Bram's two quotes is current", "Get Petra's written approval for the wiring", "Choose the worktop", "Book the electrician's inspection", "Order the oven and hob", "Empty the kitchen cupboards", "Apologise to Theo and agree drilling hours", "Pay Bram's second instalment"],
    meetings: ["Kitchen site visit with Bram", "Call with Petra about the wiring"], topics: [["Quote", "Bram's quote was revised after the wiring inspection.", "the wiring is replaced before the units go in", "whether 12800 or 13900 EUR is the agreed price"], ["Hours", "A neighbour complained about early drilling.", "no drilling before nine", "whether Saturday work is allowed"]],
    docs: ["Kitchen plan and measurements"], captures: ["Photo: the fuse box", "Quote from Bram, second version", "Email from Petra: conditions for the wiring work"],
  },
  {
    key: "prj:half-marathon", name: "Half marathon training", area: "area:health", status: "Active", priority: "Medium", dates: [-49, 96], goal: "goal:half-marathon", client: null, people: ["per:sofia", "per:ines"], settings: {},
    summary: "Sixteen weeks of training for the spring half marathon.", facts: { runs_a_week: "three" },
    tasks: ["Do this week's long run", "Book the next physio check", "Buy new running shoes", "Register for the race", "Add the strength session on Thursdays", "Ask Sofia about the taper weeks"],
    meetings: ["Physio check with Ines", "Training plan review with Sofia"], topics: [["Knee", "The knee holds up to fourteen kilometres.", "long runs grow by two kilometres a fortnight", "whether to run on consecutive days"]], docs: ["Half marathon training plan"], captures: ["Note: how the knee felt after 14 km", "File: race registration confirmation"],
  },
  {
    key: "prj:tax-2026", name: "Tax return 2026", area: "area:finances", status: "Active", priority: "High", dates: [-60, -5], goal: null, client: null, people: ["per:adaeze"], settings: {},
    summary: "Sam's personal tax return for 2026.", facts: { missing: "the pension statement and two donation receipts" },
    tasks: ["Send Adaeze the pension statement", "Find the two donation receipts", "Total the home-office costs", "Sign the return"],
    meetings: ["Tax return call with Adaeze"], topics: [["Missing papers", "Two papers are missing for the return.", "Adaeze files as soon as the statement arrives", "whether the home office counts for the whole year"]], docs: ["Tax return papers list"], captures: ["Email from Adaeze: what is still missing"],
  },
  {
    // Planted neglect: Active, with nothing done for six weeks.
    key: "prj:pension", name: "Pension consolidation", area: "area:finances", status: "Active", priority: "Low", dates: [-120, 40], goal: null, client: null, people: [], settings: {},
    summary: "Bring three old pension pots into one.", facts: { providers: "three" },
    tasks: ["Request transfer values from the three providers", "Compare the fees of the receiving fund"], meetings: [], topics: [["Transfer", "Three old pots could move into one.", "nothing yet", "whether an exit fee applies"]], docs: [], captures: [],
  },
  {
    key: "prj:winter-course", name: "Makers winter course", area: "area:makers", status: "Planned", priority: "Medium", dates: [20, 76], goal: null, client: "org:riverside", people: ["per:gwen", "per:idris", "per:tamsin"], settings: {},
    summary: "An eight-week beginners' course in electronics at Riverside Makers.", facts: { places: "twelve", sessions: "Saturdays, 10:00 to 12:30" },
    tasks: ["Write the course outline", "Order twelve starter kits", "Agree the safety briefing with Idris", "Open sign-up with Gwen", "Print the handouts for week one"],
    meetings: ["Course planning with Gwen and Idris"], topics: [["Places", "The room holds twelve at the benches.", "twelve places, Saturdays", "whether under-sixteens need a guardian"]], docs: ["Winter course outline"], captures: ["Note: kit list from last year", "Email from Gwen: room booking confirmed"],
  },
  {
    key: "prj:castellan-handover", name: "Castellan archive handover", area: "area:client-work", status: "Done", priority: "Low", dates: [-400, -330], goal: null, client: "org:castellan", people: ["per:wendell"], settings: {}, archived: true,
    summary: "Hand the article archive back to Castellan Media and close the account.", facts: { archive: "delivered as static files" },
    tasks: ["Deliver the archive export", "Send the final invoice"], meetings: ["Castellan handover call"], topics: [["Handover", "The archive goes back as static files.", "the account is closed", "nothing"]], docs: ["Castellan handover record"], captures: [],
  },
  {
    key: "prj:shed", name: "Garden shed for Rosa", area: "area:home", status: "Done", priority: "Low", dates: [-80, -50], goal: null, client: null, people: ["per:rosa"], settings: {},
    summary: "Build a small shed in Rosa's garden.", facts: { built_in: "two weekends" }, tasks: ["Buy the timber", "Treat the wood", "Fit the door"], meetings: [], topics: [["Shed", "A small shed for garden tools.", "done", "nothing"]], docs: ["Shed cutting list"], captures: ["Photo: the finished shed"],
  },
  // Planted gap: a project with no Area, Priority, Dates, people or work.
  { key: "prj:podcast", name: "Loose idea: a podcast about small studios", area: null, status: "Planned", priority: null, dates: null, goal: null, client: null, people: [], settings: {}, summary: "", facts: {}, tasks: [], meetings: [], topics: [], docs: [], captures: [] },
  // Cancelled (0119 §3, migration 0032): closed without finishing, with open tasks and an end date still ahead, so its Countdown is
  // empty and its tasks' project is closed. Its tasks are made last in seed.mjs, so no other row's generated state moves.
  {
    key: "prj:fair-kiosk", name: "Makers fair booking kiosk", area: "area:makers", status: "Cancelled", priority: "Low", dates: [-40, 12], goal: null, client: null, people: [], settings: {},
    summary: "A booking kiosk for the Makers winter fair, cancelled when the fair was called off.", facts: {},
    tasks: [], meetings: [], topics: [["Kiosk", "The winter fair was called off, so the kiosk is not built.", "the kiosk is cancelled", "nothing"]], docs: [], captures: [],
  },
];

// [key, name, area, projects, workflow, overviewOffset, archived]
export const FACTORIES = [
  ["fac:harbor-api", "harbor-api", "area:client-work", ["prj:harbor"], "Connected", -1, false],
  ["fac:harbor-web", "harbor-web", "area:client-work", ["prj:harbor"], "Connected", -3, false],
  ["fac:orbit-app", "orbit-app", "area:client-work", ["prj:orbit"], "Connected", -2, false],
  ["fac:quill", "quill", "area:studio-ops", ["prj:quill"], "Standard", -9, false],
  ["fac:studio-site", "studio-site", "area:studio-ops", [], "Standard", null, false],
  ["fac:course-kit", "Course kit (a plain folder)", "area:makers", ["prj:winter-course"], "Standard", -14, false],
  ["fac:castellan-export", "castellan-export", "area:client-work", ["prj:castellan-handover"], "Standard", -330, true],
];

// Tasks that belong to no project: personal errands, an Area only, or nothing at all.
export const LOOSE_TASKS = [
  ["Renew the liability insurance with Leon", "area:studio-ops"], ["Back up the studio's shared drive", "area:studio-ops"], ["Review Felix's pay", "area:studio-ops"],
  ["Follow up with the second reference for Kessel", "area:pipeline"], ["Update the price list", "area:pipeline"],
  ["Bleed the radiators", "area:home"], ["Reply to Marlow about the stairwell light", "area:home"], ["Renew the home insurance", "area:finances"],
  ["Book the dentist", "area:health"], ["Order contact lenses", "area:health"], ["Move the savings standing order to the first", "area:finances"],
  ["Tidy the tool wall on Saturday", "area:makers"], ["Reply to Gwen about the spring term", "area:makers"],
  ["Read the book Corin lent", "area:reading"], ["Sign up for the typography course", "area:reading"],
  ["Call Rosa about the anniversary trip", null], ["Return the borrowed drill to Theo", null], ["Cancel the unused cloud storage plan", null], ["Find the passport", null], ["Think about a studio retreat", null],
];
