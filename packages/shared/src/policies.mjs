export const terms = {
  updated: "Last updated 12 December 2026 · applies to the FindNearPG app.",
  sections: [
    {
      title: 'What FindNearPG does',
      body: 'FindNearPG lists paying-guest accommodation in Bengaluru and connects renters with verified owners. We are not the landlord, we do not collect rent, and a visit request is not a confirmed booking or a tenancy agreement.',
    },
    {
      title: 'Your account',
      body: 'You must be 18 or older and give an email address you control. Keep your password private. We email a six-digit code for verification or password recovery. Keep that code private too. One account per person. Owner accounts are reviewed by our team before a listing goes live.',
    },
    {
      title: 'Listings and accuracy',
      body: 'Rents shown are monthly and exclude the deposit unless a listing says otherwise. Owners are responsible for the accuracy of beds, rent, deposit, food and house rules. The rent captured when you send a visit request is kept with that request, so later edits do not rewrite your record.',
    },
    {
      title: 'Visits and contact details',
      body: 'Ask for a visit from the listing. The owner accepts or declines. FindNearPG takes no payment for a visit request. A published listing shows its address; verified owner contact details are public on the listing, including before a visit request. Use them only to arrange a visit. Never share passwords or one-time codes. Do not republish an owner’s contact details or photos.',
    },
    {
      title: 'Reviews',
      body: 'Reviews open once an owner marks your visit as completed, and one review is allowed per visit. Write about your own experience. We remove reviews that contain contact details, abuse, or claims about someone’s identity, and we record moderation actions.',
    },
    {
      title: 'Acceptable use',
      body: 'Do not scrape the service, attempt to reach accounts or data that are not yours, upload files that are not photos of the property, or use the support form to send spam. We rate-limit and may suspend accounts that do.',
    },
    {
      title: 'Changes and contact',
      body: 'We may update these terms as the product changes and will note material changes in the app. Send questions through Help and support.',
    },
  ],
};
export const privacy = {
  updated: "Last updated 17 December 2026 · FindNearPG, Bengaluru.",
  sections: [
    {
      title: 'Optional location search',
      body: 'Use current location asks for permission when you tap it. On the renter website, your browser matches your location to nearby place names using a local index. In the app, your phone’s location service converts coordinates into a place name. FindNearPG receives search terms such as city and locality, not your coordinates. When no listing matches a typed area, the area text and selected city may be sent to Google Places to suggest localities. These suggestions are used only for the current search and are not added to recent locations. Near me converts your position on your device and sends an approximate grid identifier and radius for distance matching. Saved searches can include these on this device. When an owner previews a pin or a renter views a property map, the displayed coordinates are sent to Google Maps to render the map. Owner previews use the entered pin; renter maps use only the public approximate area. Owners can supply a property pin for distance matching and admin review. Public results show the approximate zone. Recent location choices are kept in memory. You can search manually and manage permission in your browser or phone settings.',
    },
    {
      title: 'Optional device notifications',
      body: 'If you turn on push alerts, we use a device notification token to send a generic update through Expo and Apple or Google. Message details stay in your inbox. Turn alerts off in Notifications. Registrations are removed after the session ends.',
    },
    {
      title: 'Google sign-in',
      body: 'If you choose Google, we use your Google account identifier, name and verified email to create or find your FindNearPG account. We store the identifier with your account. We do not keep Google access tokens or receive your Google password. You can also sign in with email and set a password through email recovery.',
    },
    {
      title: 'What we collect',
      body: 'We store your name, email, optional phone, account role, sign-in records, shortlists, visit requests, reviews, support messages and notifications. Owners also provide listing details, photos, verification references and visit decisions.',
    },
    {
      title: 'Why we hold it',
      body: 'To run your account, show listings, pass a visit request to the right owner, keep the rent as it was when you asked, let you review a completed visit, and answer support messages. We do not sell personal data and we do not use it for advertising.',
    },
    {
      title: 'Who can see what',
      body: 'Search results show PG details, never your account. An owner sees the name, optional phone number and message of a renter who requested a visit on their listing. Other renters see your first name, rating and review. Moderators see listings and verification documents to approve or reject them.',
    },
    {
      title: 'Contact details',
      body: 'A published listing shows the property address. The verified owner’s contact details are public on the listing, including before a visit request. Use them only to arrange a visit.',
    },
    {
      title: 'Passwords and codes',
      body: 'Passwords are stored as slow one-way hashes, never as plain text. Sign-in and reset codes are hashed too, expire after ten minutes, allow five attempts and are rate-limited. Session tokens are random, stored hashed on the server and expire; signing out revokes the session on that device.',
    },
    {
      title: 'Photos and files',
      body: 'Uploads are limited to JPEG, PNG or WebP images up to 5 MB and 25 megapixels. The service decodes and resizes new uploads and removes image metadata. Other file types are refused.',
    },
    {
      title: 'Keeping and removing data',
      body: 'Delete your account in Account → Delete account in the app, or visit /account-deletion on the FindNearPG website. We verify your password, revoke sessions, remove contact and verification data and uploaded files, and cancel active visit requests. To preserve the other participant’s history, booking receipts remain with your identity removed and owner listings are archived without owner details. The deletion screen reports when file cleanup is complete.',
    },
    {
      title: 'Where it is processed',
      body: 'The app talks to the FindNearPG API over HTTPS. Production data lives in the project’s Postgres database in the region configured for that environment. Support uses the reply address you enter in the form.',
    },
  ],
};
