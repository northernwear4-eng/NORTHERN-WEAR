/**
 * Branded HTML email templates. Inline styles only (email clients ignore
 * <style> blocks inconsistently). Every template returns { subject, html, text }.
 */
const C = { bg: '#FAF8F4', ink: '#1C1C1C', muted: '#6B6B6B', line: '#E7E2D9', accent: '#1F4D3A', gold: '#B8955A' };

const escape = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function layout({ preheader, heading, body, cta, footnote }) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:${C.bg};font-family:Manrope,Helvetica,Arial,sans-serif;color:${C.ink}">
<span style="display:none;max-height:0;overflow:hidden">${escape(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};padding:40px 16px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid ${C.line};border-radius:12px">
<tr><td style="padding:32px 40px 8px;text-align:center;border-bottom:1px solid ${C.line}">
  <div style="font-family:'Cormorant Garamond',Georgia,serif;font-size:26px;letter-spacing:6px;color:${C.ink}">NORTH WEAR</div>
  <div style="font-size:10px;letter-spacing:4px;color:${C.gold};margin:6px 0 20px">BESPOKE · AREWA</div>
</td></tr>
<tr><td style="padding:32px 40px">
  <h1 style="font-family:'Cormorant Garamond',Georgia,serif;font-weight:600;font-size:28px;line-height:1.2;margin:0 0 16px">${escape(heading)}</h1>
  <div style="font-size:15px;line-height:1.65;color:${C.ink}">${body}</div>
  ${
    cta
      ? `<p style="margin:28px 0"><a href="${cta.url}" style="display:inline-block;background:${C.accent};color:#fff;text-decoration:none;padding:14px 28px;border-radius:6px;font-weight:600;font-size:14px">${escape(cta.label)}</a></p>
         <p style="font-size:12px;color:${C.muted};word-break:break-all">If the button doesn't work, paste this link into your browser:<br>${cta.url}</p>`
      : ''
  }
  ${footnote ? `<p style="font-size:13px;color:${C.muted};margin-top:24px">${footnote}</p>` : ''}
</td></tr>
<tr><td style="padding:20px 40px 28px;border-top:1px solid ${C.line};font-size:12px;color:${C.muted};text-align:center">
  North Wear · Tailored in Northern Nigeria<br>You're receiving this because of activity on your North Wear account.
</td></tr>
</table></td></tr></table></body></html>`;
}

export function verifyEmail({ name, url }) {
  const first = name?.split(' ')[0] || 'there';
  return {
    subject: 'Confirm your email for North Wear',
    html: layout({
      preheader: 'One tap to confirm your email.',
      heading: `Barka da zuwa, ${first}.`,
      body: `<p>Thank you for joining North Wear. Please confirm this is your email so we can send order updates, fitting reminders and receipts to the right place.</p>`,
      cta: { label: 'Confirm my email', url },
      footnote: 'This link expires in 24 hours. If you did not create an account, you can ignore this email.',
    }),
    text: `Barka da zuwa, ${first}. Confirm your email for North Wear: ${url} (expires in 24 hours).`,
  };
}

export function passwordReset({ name, url }) {
  const first = name?.split(' ')[0] || 'there';
  return {
    subject: 'Reset your North Wear password',
    html: layout({
      preheader: 'A link to choose a new password.',
      heading: `Let's get you back in, ${first}.`,
      body: `<p>Someone (hopefully you) asked to reset the password on your North Wear account. Tap below to choose a new one.</p>`,
      cta: { label: 'Choose a new password', url },
      footnote: "This link expires in 1 hour. If you didn't ask for this, your account is safe and you can ignore this email.",
    }),
    text: `Reset your North Wear password: ${url} (expires in 1 hour).`,
  };
}

export function passwordChanged({ name }) {
  const first = name?.split(' ')[0] || 'there';
  return {
    subject: 'Your North Wear password was changed',
    html: layout({
      preheader: 'Your password was just changed.',
      heading: 'Password updated',
      body: `<p>Hi ${escape(first)}, the password on your account was just changed and you've been signed out on other devices.</p><p>If this wasn't you, reply to this email straight away and we'll help secure your account.</p>`,
    }),
    text: `Hi ${first}, your North Wear password was just changed. If this wasn't you, reply to this email.`,
  };
}

export function tryOnReady({ name, styleName, url }) {
  const first = name?.split(' ')[0] || 'there';
  return {
    subject: `Your ${styleName} try-on is ready`,
    html: layout({
      preheader: `See yourself in the ${styleName}.`,
      heading: 'Your try-on is ready',
      body: `<p>Sannu ${escape(first)},</p><p>We've finished dressing you in the <strong>${escape(styleName)}</strong>. Have a look, try a different fabric, or order it when you're happy.</p>`,
      cta: { label: 'See my try-on', url },
      footnote: 'Try-on photos are deleted automatically after 30 days. You can delete them sooner from your account.',
    }),
    text: `Sannu ${first},\n\nYour try-on of the ${styleName} is ready: ${url}\n\nTry-on photos are deleted automatically after 30 days.`,
  };
}

const firstName = (name) => escape(name?.split(' ')[0] || 'there');
const row = (left, right, strong = false) =>
  `<tr><td style="padding:6px 0;color:${C.muted}">${left}</td><td style="padding:6px 0;text-align:right;${strong ? 'font-weight:700' : ''}">${right}</td></tr>`;

export function orderConfirmation({ name, orderNo, items = [], total, paid, balance, awaitingMeasurements, dueDate, pickup, visit, ownFabric, url }) {
  const lines = items
    .map((i) => `<tr><td style="padding:8px 0;border-bottom:1px solid ${C.line}">${escape(i.name)}${i.fabric ? `<br><span style="color:${C.muted};font-size:13px">${escape(i.fabric)}${i.qty > 1 ? ` · ×${i.qty}` : ''}</span>` : ''}</td><td style="padding:8px 0;border-bottom:1px solid ${C.line};text-align:right">${i.price}</td></tr>`)
    .join('');
  const next = awaitingMeasurements
    ? visit
      ? `<p><strong>Next:</strong> your measurement visit, ${escape(visit)}. Once we have your measurements, cutting starts.</p>`
      : `<p><strong>Next:</strong> we need your measurements before we cut. Add them from your order page whenever you're ready, or book a visit and we'll take them for you.</p>`
    : `<p><strong>Next:</strong> your tailor checks your measurements and reserves the fabric. We'll email you at every stage.</p>`;
  // The customer is bringing their own cloth: tell them exactly where it goes and what to write on it.
  const fabricBlock = ownFabric
    ? `<div style="margin:16px 0;padding:14px 16px;border-left:3px solid ${C.gold};background:${C.bg}"><p style="margin:0 0 8px"><strong>Your fabric:</strong> we cut once it reaches us.</p><ul style="margin:0 0 8px;padding-left:18px">${ownFabric.items.map((i) => `<li>${escape(i)}</li>`).join('')}</ul><p style="margin:0">${ownFabric.courier ? 'Send it' : 'Bring it'} to <strong>${escape(ownFabric.address)}</strong> with <strong>${escape(orderNo)}</strong> written on the bag or parcel.${ownFabric.phone ? ` Questions? Call ${escape(ownFabric.phone)}.` : ''}</p></div>`
    : '';
  return {
    subject: `Order ${orderNo} confirmed`,
    html: layout({
      preheader: `We've received your order ${orderNo}.`,
      heading: `Na gode, ${firstName(name)}. Your order is in.`,
      body: `<p>Order <strong>${escape(orderNo)}</strong> is confirmed and we've received your payment.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;font-size:14px">${lines}
${row('Order total', total)}${row('Paid today', paid, true)}${balance ? row('Balance when ready', balance) : ''}</table>
${next}${fabricBlock}
<p>We expect it to be ready around <strong>${escape(dueDate)}</strong> for ${pickup ? 'pickup at the workshop' : 'delivery'}.</p>`,
      cta: { label: 'Track my order', url },
      footnote: 'Questions about fit or fabric? Reply to this email or message us on WhatsApp.',
    }),
    text: `Order ${orderNo} confirmed. Paid ${paid} of ${total}.${balance ? ` Balance ${balance} when ready.` : ''}${ownFabric ? ` Your fabric: ${ownFabric.courier ? 'send' : 'bring'} it to ${ownFabric.address} marked ${orderNo}; we cut once it arrives.` : ''} Expected around ${dueDate}. Track it: ${url}`,
  };
}

/** To a tailor, the moment they are put on an order. */
export function orderAssigned({ name, orderNo, assignedBy, customer, items = [], stage, dueDate, measurementsNeeded, ownFabric, customerNotes, url }) {
  const fabricRow = ownFabric ? row('Fabric', ownFabric === 'received' ? 'The customer’s own, at the workshop' : 'The customer’s own, not here yet') : '';
  const list = items.map((i) => `<li>${escape(i)}</li>`).join('');
  return {
    subject: `${orderNo} is yours: ${items[0] || 'new work'}${items.length > 1 ? ` and ${items.length - 1} more` : ''}`,
    html: layout({
      preheader: `${assignedBy} put you on ${orderNo}${dueDate ? `, promised for ${dueDate}` : ''}.`,
      heading: `New work for you, ${firstName(name)}`,
      body: `<p>${escape(assignedBy)} has put you on order <strong>${escape(orderNo)}</strong> for ${escape(customer)}.</p>
<ul style="padding-left:20px;margin:0 0 16px">${list}</ul>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;font-size:14px">${row('Stage now', escape(stage))}${row('Promised for', dueDate ? escape(dueDate) : 'No date set yet')}${row('Measurements', measurementsNeeded ? 'Still waiting on the customer' : 'On the order')}${fabricRow}</table>
${customerNotes ? `<p style="border-left:3px solid ${C.gold};padding-left:12px"><em>The customer wrote:</em> ${escape(customerNotes)}</p>` : ''}`,
      cta: { label: 'Open the order', url },
      footnote: 'It is on your dashboard under My work too. Move it along the stages there as you go, so everyone can see where it stands.',
    }),
    text: `${assignedBy} has put you on ${orderNo} for ${customer}:
${items.map((i) => `- ${i}`).join('\n')}
Stage now: ${stage}. Promised for: ${dueDate || 'no date set yet'}. Measurements: ${measurementsNeeded ? 'still waiting on the customer' : 'on the order'}.${customerNotes ? `\nThe customer wrote: ${customerNotes}` : ''}
${url}`,
  };
}

export function orderStatus({ name, orderNo, status, statusLabel, description, note, url, balanceDue, reviewUrl, pickup }) {
  const heading =
    status === 'ready' ? `Your order is ready, ${firstName(name)}` : status === 'delivered' ? 'Wear it well' : status === 'fitting' ? 'Time for your fitting' : `${statusLabel}: ${orderNo}`;
  const readyLine = status === 'ready' ? `<p>${pickup ? 'Come by the workshop whenever suits you during opening hours.' : "We'll be in touch to arrange delivery."}</p>` : '';
  const balanceLine = balanceDue ? `<p>There is a balance of <strong>${balanceDue}</strong> to pay. You can pay it online from your order page before you collect.</p>` : '';
  return {
    subject: status === 'ready' ? `Order ${orderNo} is ready` : `Order ${orderNo}: ${statusLabel}`,
    html: layout({
      preheader: `${statusLabel}. ${description}`,
      heading,
      body: `<p>${escape(description)}</p>${note ? `<p style="border-left:3px solid ${C.gold};padding-left:12px;color:${C.ink}"><em>From your tailor:</em> ${escape(note)}</p>` : ''}${readyLine}${balanceLine}`,
      cta: reviewUrl ? { label: 'Tell us how it fits', url: reviewUrl } : { label: balanceDue ? 'Pay balance' : 'See my order', url },
      footnote: `Order ${escape(orderNo)}. You can turn off order emails in your account settings.`,
    }),
    text: `Order ${orderNo}: ${statusLabel}. ${description}${note ? `\nNote: ${note}` : ''}${balanceDue ? `\nBalance due: ${balanceDue}` : ''}\n${reviewUrl || url}`,
  };
}

export function paymentReceived({ name, orderNo, amount, ref, url }) {
  return {
    subject: `Payment received for ${orderNo}`,
    html: layout({
      preheader: `${amount} received. Thank you.`,
      heading: `Thank you, ${firstName(name)}`,
      body: `<p>We've received <strong>${escape(amount)}</strong> for order <strong>${escape(orderNo)}</strong>.</p><p style="color:${C.muted};font-size:13px">Payment reference: ${escape(ref)}</p>`,
      cta: { label: 'See my order', url },
    }),
    text: `We've received ${amount} for order ${orderNo} (ref ${ref}). ${url}`,
  };
}

export function measurementReminder({ name, orderNo, url, bookUrl, count }) {
  return {
    subject: count > 1 ? `Still waiting on your measurements for ${orderNo}` : `We need your measurements for ${orderNo}`,
    html: layout({
      preheader: 'Your tailor is ready to cut as soon as we have them.',
      heading: `Sannu ${firstName(name)}, one more thing`,
      body: `<p>Your order <strong>${escape(orderNo)}</strong> is paid and the fabric is set aside, but we can't cut until we have your measurements.</p>
<p>It takes about ten minutes with a tape measure and our guide shows each one. Prefer us to do it? <a href="${bookUrl}" style="color:${C.accent}">Book a measurement visit</a>.</p>`,
      cta: { label: 'Add my measurements', url },
    }),
    text: `We need your measurements for ${orderNo}. Add them: ${url}  Or book a visit: ${bookUrl}`,
  };
}

export function appointmentConfirmed({ name, typeLabel, when, location, staffName, url }) {
  return {
    subject: `Booked: ${typeLabel}, ${when}`,
    html: layout({
      preheader: `${typeLabel} on ${when}.`,
      heading: `See you soon, ${firstName(name)}`,
      body: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;margin:8px 0 16px">${row('What', escape(typeLabel))}${row('When', escape(when), true)}${row('Where', escape(location || 'North Wear Workshop'))}${staffName ? row('With', escape(staffName)) : ''}</table>
<p>We'll remind you the day before and two hours before. Need to change it? Reply to this email or message us on WhatsApp.</p>`,
      cta: { label: 'View booking', url },
    }),
    text: `Booked: ${typeLabel}, ${when} at ${location}. ${url}`,
  };
}

export function appointmentReminder({ name, typeLabel, when, location, lead, url }) {
  return {
    subject: `Reminder: ${typeLabel} ${lead}`,
    html: layout({
      preheader: `${typeLabel}, ${when}.`,
      heading: `Your ${typeLabel.toLowerCase()} is ${escape(lead)}`,
      body: `<p>Sannu ${firstName(name)}, a quick reminder: <strong>${escape(when)}</strong> at ${escape(location || 'the workshop')}.</p><p>For a fitting, wear the shoes you plan to wear with the garment.</p>`,
      cta: { label: 'View booking', url },
    }),
    text: `Reminder: ${typeLabel} ${lead}, ${when} at ${location}.`,
  };
}

/* ───────────────────────── Academy ───────────────────────── */

export function enrolmentWelcome({ name, programme, cohort, startDate, firstSession, location, paid, balance, nextDue, url }) {
  return {
    subject: `You’re in: ${programme}`,
    html: layout({
      preheader: `Your seat in ${cohort} is confirmed.`,
      heading: `Barka da zuwa, ${firstName(name)}. Your seat is yours.`,
      body: `<p>Welcome to the North Wear Academy. Your place on <strong>${escape(programme)}</strong> (${escape(cohort)}) is confirmed.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;margin:8px 0 16px">${row('Starts', escape(startDate), true)}${firstSession ? row('First class', escape(firstSession)) : ''}${row('Where', escape(location || 'North Wear Workshop, Kano'))}${row('Paid today', escape(paid))}${balance ? row('Balance', escape(balance)) : ''}${nextDue ? row('Next instalment', escape(nextDue)) : ''}</table>
<p>Your workspace is open now: the week-one reading is already there, and you can add the class schedule to your calendar in one tap. Bring a notebook and comfortable shoes on day one; we provide the machines.</p>`,
      cta: { label: 'Open my workspace', url },
      footnote: 'Questions before you start? Reply to this email or message us on WhatsApp.',
    }),
    text: `Welcome to ${programme} (${cohort}). Starts ${startDate}.${firstSession ? ` First class: ${firstSession}.` : ''} Paid ${paid}.${balance ? ` Balance ${balance}.` : ''} Your workspace: ${url}`,
  };
}

export function feePaymentReceived({ name, programme, amount, balance, ref, url }) {
  return {
    subject: `Fee payment received: ${programme}`,
    html: layout({
      preheader: `${amount} received. Thank you.`,
      heading: `Thank you, ${firstName(name)}`,
      body: `<p>We've received <strong>${escape(amount)}</strong> towards <strong>${escape(programme)}</strong>.</p><p>${balance ? `Remaining balance: <strong>${escape(balance)}</strong>.` : 'Your fees are now paid in full.'}</p><p style="color:${C.muted};font-size:13px">Payment reference: ${escape(ref)}</p>`,
      cta: { label: 'Back to my workspace', url },
    }),
    text: `We've received ${amount} for ${programme} (ref ${ref}).${balance ? ` Balance: ${balance}.` : ' Paid in full.'} ${url}`,
  };
}

export function instalmentReminder({ name, programme, amount, due, stage, graceEnds, url }) {
  const subject =
    stage === 'pre' ? `Your next instalment for ${programme} is due ${due}` : stage === 'due' ? `Instalment due today: ${programme}` : `Your instalment for ${programme} is overdue`;
  const body =
    stage === 'late'
      ? `<p>Sannu ${firstName(name)}, your instalment of <strong>${escape(amount)}</strong> was due on ${escape(due)}. Everything is still open to you until <strong>${escape(graceEnds)}</strong>; after that, new lessons wait until it's paid. If money is tight this month, reply and talk to us. We would rather find a way than lose you.</p>`
      : `<p>Sannu ${firstName(name)}, a gentle reminder that your next instalment of <strong>${escape(amount)}</strong> for ${escape(programme)} is due <strong>${escape(due)}</strong>.</p><p>It takes a minute from your workspace.</p>`;
  return {
    subject,
    html: layout({ preheader: `${amount} · ${due}`, heading: stage === 'late' ? 'A quick word about fees' : 'Your next instalment', body, cta: { label: 'Pay now', url } }),
    text: `${subject}. Amount: ${amount}. Pay from your workspace: ${url}`,
  };
}

export function assignmentGraded({ name, assignment, programme, decision, score, feedback, url }) {
  const resubmit = decision === 'resubmit';
  return {
    subject: resubmit ? `Have another go: ${assignment}` : `Graded: ${assignment}`,
    html: layout({
      preheader: resubmit ? 'Your tutor has asked for a resubmission.' : `You scored ${score}.`,
      heading: resubmit ? `Nearly there, ${firstName(name)}` : `Your ${escape(assignment)} is graded`,
      body: `<p>${resubmit ? `Your tutor has looked at <strong>${escape(assignment)}</strong> for ${escape(programme)} and would like you to have another go.` : `You scored <strong>${escape(score)}</strong> on <strong>${escape(assignment)}</strong>.`}</p>
<blockquote style="margin:16px 0;padding:12px 16px;border-left:3px solid ${C.gold};background:${C.bg};font-size:14px;color:${C.ink}">${escape(feedback)}</blockquote>`,
      cta: { label: resubmit ? 'Resubmit my work' : 'See the feedback', url },
    }),
    text: `${resubmit ? 'Resubmission requested' : `Scored ${score}`} on ${assignment}. Feedback: ${feedback}\n${url}`,
  };
}

export function certificateIssued({ name, programme, certNo, grade, url, verifyUrl }) {
  return {
    subject: `Congratulations! Your ${programme} certificate`,
    html: layout({
      preheader: `Certificate ${certNo} is ready to download.`,
      heading: `Mun taya ka murna, ${firstName(name)}!`,
      body: `<p>You have completed <strong>${escape(programme)}</strong> with a grade of <strong>${escape(grade)}</strong>. Your certificate is ready.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;margin:8px 0 16px">${row('Certificate no.', escape(certNo), true)}${row('Grade', escape(grade))}</table>
<p>Anyone can check it is genuine at <a href="${verifyUrl}" style="color:${C.accent}">${escape(verifyUrl)}</a>. Add it to your LinkedIn profile and your CV; employers in our network look for it.</p>`,
      cta: { label: 'Download my certificate', url },
    }),
    text: `Congratulations! Certificate ${certNo} for ${programme} (${grade}). Download: ${url} Verify: ${verifyUrl}`,
  };
}

export function waitlistSeat({ name, programme, cohort, url }) {
  return {
    subject: `A seat has opened: ${programme}`,
    html: layout({
      preheader: `${cohort} has a free seat.`,
      heading: `Good news, ${firstName(name)}`,
      body: `<p>A seat has just opened in <strong>${escape(programme)}</strong>, ${escape(cohort)}. You were on the waitlist, so we're telling you first.</p><p>Seats go to whoever enrols first, so don't wait too long.</p>`,
      cta: { label: 'Claim the seat', url },
    }),
    text: `A seat has opened in ${programme} (${cohort}). Enrol: ${url}`,
  };
}

/* ── Careers ── */

export function creditsAdded({ name, credits, balance, amount, ref, url }) {
  return {
    subject: `${credits} try-ons added to your account`,
    html: layout({
      preheader: `You now have ${balance} try-ons to use whenever you like.`,
      heading: 'Your try-ons are ready',
      body: `<p>Salam ${firstName(name)},</p><p>Thank you. We’ve added <strong>${credits} try-ons</strong> to your account. You now have <strong>${balance}</strong> to use whenever you like, on top of your free try-ons each day. They don’t expire.</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;font-size:14px">${row('Paid', escape(amount))}${row('Reference', escape(ref))}</table>`,
      cta: { label: 'Try something on', url },
    }),
    text: `We've added ${credits} try-ons to your account. You now have ${balance}. Paid ${amount}, reference ${ref}. ${url}`,
  };
}

export function applicationReceived({ name, job, talentPool, verifiedGraduate, url }) {
  return {
    subject: talentPool ? 'You’re in the North Wear talent pool' : `We’ve got your application: ${job}`,
    html: layout({
      preheader: 'Thank you for sending your work.',
      heading: `Na gode, ${firstName(name)}.`,
      body: `<p>${
        talentPool
          ? 'You’re now in our talent pool. When a role opens that suits your work, we’ll come to you first.'
          : `Thank you for applying for <strong>${escape(job)}</strong>. A member of the workshop team looks at every portfolio, usually within a week.`
      }</p>${verifiedGraduate ? '<p>Your North Wear Academy certificate checked out, so your application carries our <strong>Verified Graduate</strong> mark.</p>' : ''}<p>You can follow where your application is from your account.</p>`,
      cta: { label: 'Track my application', url },
    }),
    text: `Thank you for applying${talentPool ? ' to our talent pool' : ` for ${job}`}. Track it: ${url}`,
  };
}

/** Pipeline updates; the wording comes from the team's editable stage templates. */
export function applicationStage({ subject, paragraphs = [], url }) {
  return {
    subject,
    html: layout({
      preheader: paragraphs[1] || paragraphs[0] || subject,
      heading: subject,
      body: paragraphs.map((p) => `<p>${escape(p).replace(/\n/g, '<br>')}</p>`).join(''),
      cta: url ? { label: 'View my application', url } : undefined,
    }),
    text: `${paragraphs.join('\n\n')}${url ? `\n\n${url}` : ''}`,
  };
}

/** To the business inbox: someone wrote in from the contact page. */
export function contactReceived({ name, email, phone, topic, message, url }) {
  return {
    subject: `New message: ${topic} (from ${name})`,
    html: layout({
      preheader: message.slice(0, 120),
      heading: `${escape(name)} wrote in`,
      body: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;font-size:14px">${row('About', escape(topic))}${row('Email', escape(email))}${phone ? row('Phone', escape(phone)) : ''}</table><p style="white-space:pre-wrap;border-left:3px solid ${C.gold};padding-left:12px">${escape(message)}</p><p style="color:${C.muted};font-size:13px">Reply to this email to answer them directly.</p>`,
      cta: { label: 'Open in the admin', url },
    }),
    text: `${name} (${email}${phone ? `, ${phone}` : ''}) about ${topic}:

${message}

${url}`,
  };
}

/** To the person who wrote in, so they know it arrived. */
export function contactThanks({ name, topic, message, hours, whatsappUrl }) {
  return {
    subject: 'We’ve got your message',
    html: layout({
      preheader: 'Thank you for writing. Someone from the workshop will reply soon.',
      heading: `Thank you, ${firstName(name)}`,
      body: `<p>Your message about <strong>${escape(topic.toLowerCase())}</strong> has reached the workshop. One of us will reply, usually within a working day.</p><p style="white-space:pre-wrap;color:${C.muted};border-left:3px solid ${C.line};padding-left:12px">${escape(message.length > 600 ? `${message.slice(0, 600)}…` : message)}</p>${hours ? `<p style="font-size:13px;color:${C.muted}">We’re open ${escape(hours)}.</p>` : ''}`,
      cta: whatsappUrl ? { label: 'Need it sooner? WhatsApp us', url: whatsappUrl } : undefined,
      footnote: 'You’re receiving this because you wrote to us from northwear.ng.',
    }),
    text: `Thank you for your message about ${topic.toLowerCase()}. We usually reply within a working day.${whatsappUrl ? ` WhatsApp: ${whatsappUrl}` : ''}`,
  };
}

/* ── Your own style ── */

/** To a customer: the workshop has priced the design they sent (or changed the price). */
export function styleQuoted({ name, garment, fabric, price, turnaroundDays, message, repriced, url }) {
  return {
    subject: repriced ? `New price for your ${garment} in ${fabric}` : `Your ${garment} in ${fabric}: ${price}`,
    html: layout({
      preheader: `${price}, ready about ${turnaroundDays} days after we have your measurements.`,
      heading: repriced ? 'We’ve updated your price' : `We can make it, ${firstName(name)}`,
      body: `<p>Our tailors have looked at the design you sent us for a ${escape(garment.toLowerCase())} in ${escape(fabric)}.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;font-size:14px">${row('Price', `<strong>${escape(price)}</strong>, fabric and making included`)}${row('Ready in', `About ${escape(String(turnaroundDays))} days after we have your measurements`)}</table>
${message ? `<p style="border-left:3px solid ${C.gold};padding-left:12px;color:${C.ink}"><em>From your tailor:</em> ${escape(message)}</p>` : ''}
<p>Add it to your bag from your account and check out as usual. You can pay in full or a deposit, and give us your measurements at checkout.</p>`,
      cta: { label: 'Add it to my bag', url },
      footnote: 'Changed your mind? You can withdraw the design from the same page; nothing is charged until you check out.',
    }),
    text: `We can make your ${garment} in ${fabric} for ${price}, ready about ${turnaroundDays} days after we have your measurements.${message ? `\nFrom your tailor: ${message}` : ''}\nAdd it to your bag: ${url}`,
  };
}

/** To a customer: the workshop can't make the design they sent, and why. */
export function styleDeclined({ name, garment, fabric, message, url }) {
  return {
    subject: `About your ${garment} in ${fabric}`,
    html: layout({
      preheader: 'We looked at your design carefully.',
      heading: `About your design, ${firstName(name)}`,
      body: `<p>Thank you for sending us your design for a ${escape(garment.toLowerCase())} in ${escape(fabric)}. We’re sorry, but we can’t make this one.</p>
<p style="border-left:3px solid ${C.gold};padding-left:12px;color:${C.ink}"><em>From your tailor:</em> ${escape(message)}</p>
<p>If you’d like to try a different design or fabric, send us another, or book a fitting and we’ll talk it through in person.</p>`,
      cta: { label: 'See my designs', url },
    }),
    text: `We can't make your ${garment} in ${fabric}. From your tailor: ${message}\n${url}`,
  };
}
