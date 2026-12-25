"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";

export type AppLanguage = "en-IN" | "bn-IN";

const bengali = JSON.parse(String.raw`{
  "Home": "হোম", "Collect": "সংগ্রহ", "Collect donation": "অনুদান সংগ্রহ", "Records": "রেকর্ড", "Approvals": "অনুমোদন", "Handover": "হস্তান্তর", "Reports": "রিপোর্ট", "Ledger": "খতিয়ান", "Admin panel": "অ্যাডমিন প্যানেল", "Donors": "দাতা", "Expenses": "খরচ", "Agreements to Pay": "পেমেন্ট চুক্তি", "Funds": "তহবিল", "More": "আরও", "Design gallery": "ডিজাইন গ্যালারি", "Workspace": "কর্মক্ষেত্র", "Notifications": "বিজ্ঞপ্তি", "Profile": "প্রোফাইল", "Festival": "উৎসব", "Choose festival": "উৎসব বেছে নিন", "Current festival": "বর্তমান উৎসব", "English": "ইংরেজি", "বাংলা": "বাংলা", "Language": "ভাষা",
  "Quick actions": "দ্রুত কাজ", "Available balance": "উপলব্ধ ব্যালেন্স", "Total expenses": "মোট খরচ", "Credits less approved debits": "অনুমোদিত জমা থেকে অনুমোদিত খরচ বাদ", "Approved expenses, payments and refunds": "অনুমোদিত খরচ, পেমেন্ট ও ফেরত", "Approved entries": "অনুমোদিত এন্ট্রি", "Awaiting review": "পর্যালোচনার অপেক্ষায়", "Recent activity": "সাম্প্রতিক কার্যকলাপ", "See all": "সব দেখুন", "Collected by": "সংগ্রহ করেছেন", "No collections yet": "এখনও কোনো সংগ্রহ নেই", "Approved and pending entries will appear here.": "অনুমোদিত ও অপেক্ষমাণ এন্ট্রি এখানে দেখা যাবে।", "Your club’s festival funds, together.": "আপনার ক্লাবের উৎসবের তহবিল, একসঙ্গে।", "No festival selected yet": "এখনও কোনো উৎসব বাছাই করা হয়নি", "Create a festival from the Committee workspace, then choose it here.": "কমিটি কর্মক্ষেত্র থেকে একটি উৎসব তৈরি করে এখানে বেছে নিন।", "Loading festival totals": "উৎসবের মোট হিসাব লোড হচ্ছে", "Approved donations": "অনুমোদিত অনুদান", "My approved collections": "আমার অনুমোদিত সংগ্রহ", "Approved contributions from every collector": "সব সংগ্রাহকের অনুমোদিত অবদান", "Your approved contributions": "আপনার অনুমোদিত অবদান", "Record a collection": "সংগ্রহ নথিভুক্ত করুন", "Review": "পর্যালোচনা", "New expense": "নতুন খরচ", "Members": "সদস্য", "Budgets": "বাজেট", "Utsav · Festival funds": "উৎসব · উৎসবের তহবিল",
  "Collections": "সংগ্রহ", "Approved donations · Mon to Sun": "অনুমোদিত অনুদান · সোম থেকে রবি", "This week": "এই সপ্তাহ", "No approved collections this week yet.": "এই সপ্তাহে এখনও কোনো অনুমোদিত সংগ্রহ নেই।", "entry": "এন্ট্রি", "entries": "এন্ট্রি",
  "Donor directory": "দাতাদের তালিকা", "Find a donor and reuse their history across festivals.": "একজন দাতাকে খুঁজুন এবং বিভিন্ন উৎসবে তাঁর ইতিহাস দেখুন।", "Add donor": "দাতা যোগ করুন", "Merge duplicates": "একই দাতার ডুপ্লিকেট রেকর্ড এক করুন", "Donor directory": "দাতাদের তালিকা", "Search donors": "দাতা খুঁজুন", "Name, locality or phone": "নাম, এলাকা বা ফোন", "Type at least 2 characters to search by name, locality or phone.": "নাম, এলাকা বা ফোন দিয়ে খুঁজতে অন্তত ২টি অক্ষর লিখুন।", "Searching donors": "দাতাদের খোঁজা হচ্ছে", "Loading donors": "দাতাদের তালিকা লোড হচ্ছে", "No matching donors": "কোনো দাতা মেলেনি", "Try another name, locality or phone number.": "অন্য নাম, এলাকা বা ফোন নম্বর দিয়ে চেষ্টা করুন।", "No donors have been added yet": "এখনও কোনো দাতা যোগ করা হয়নি", "Donors added from Collect will appear here.": "সংগ্রহ পেজ থেকে যোগ করা দাতারা এখানে দেখা যাবে।", "Contact details not added": "যোগাযোগের তথ্য দেওয়া হয়নি", "Last contribution": "শেষ অবদান", "Previous": "আগের", "Next": "পরের", "Page": "পৃষ্ঠা", "of": "এর", "Search by vendor or locality": "বিক্রেতা বা এলাকা দিয়ে খুঁজুন",
  "Who gave?": "কে দিয়েছেন?", "Browse all active donors 10 per page, or search by name, locality or phone.": "সক্রিয় সব দাতাকে প্রতি পাতায় ১০ জন করে দেখুন, অথবা নাম, এলাকা বা ফোন দিয়ে খুঁজুন।", "No contact details added": "যোগাযোগের তথ্য যোগ করা হয়নি", "Cancel edit": "সম্পাদনা বাতিল", "Edit details": "তথ্য সম্পাদনা", "Change": "পরিবর্তন", "Mobile number": "মোবাইল নম্বর", "Locality or address": "এলাকা বা ঠিকানা", "Notes": "নোট", "Add a helpful note (optional)": "প্রাসঙ্গিক নোট যোগ করুন (ঐচ্ছিক)", "Saving details…": "তথ্য সংরক্ষণ হচ্ছে…", "Save donor details": "দাতার তথ্য সংরক্ষণ করুন", "Donor name, locality or phone": "দাতার নাম, এলাকা বা ফোন", "Start typing a name": "নাম লিখতে শুরু করুন", "No matching donors found yet.": "এখনও কোনো মিলে যাওয়া দাতা পাওয়া যায়নি।", "Add a donor to make them available for every collection.": "প্রতিটি সংগ্রহে ব্যবহারের জন্য একজন দাতা যোগ করুন।", "+ Add a new donor": "+ নতুন দাতা যোগ করুন", "Full name": "পুরো নাম", "Locality": "এলাকা", "(optional)": "(ঐচ্ছিক)", "Confirm and add another donor": "নিশ্চিত করে আরেকজন দাতা যোগ করুন", "Save donor": "দাতা সংরক্ষণ করুন", "Last recorded contribution:": "শেষ নথিভুক্ত অবদান:", "Expected": "প্রত্যাশিত", "Approved · pending": "অনুমোদিত · অপেক্ষমাণ", "Remaining": "বাকি", "Remaining if pending is approved": "অপেক্ষমাণটি অনুমোদিত হলে বাকি", "Count this payment toward the current commitment": "এই পেমেন্টটি বর্তমান প্রতিশ্রুতির হিসাবে ধরুন", "This payment will be recorded as an open donation and will not change the commitment balance.": "এই পেমেন্টটি সাধারণ অনুদান হিসেবে নথিভুক্ত হবে এবং প্রতিশ্রুতির বকেয়া বদলাবে না।", "Overpaid by": "অতিরিক্ত দেওয়া হয়েছে", "You can still record this installment.": "তবুও এই কিস্তিটি নথিভুক্ত করা যাবে।", "Payment details": "পেমেন্টের বিবরণ", "The server records the amount as an exact decimal.": "সার্ভারে টাকার অঙ্ক দশমিকসহ হুবহু সংরক্ষিত হয়।", "Collection date": "সংগ্রহের তারিখ", "You can backdate up to": "পেছনের তারিখ দেওয়া যাবে সর্বোচ্চ", "days, according to club policy.": "দিন পর্যন্ত, ক্লাবের নিয়ম অনুযায়ী।", "Amount in rupees": "টাকার অঙ্ক", "Overpayment is allowed. The commitment is an expectation, not a cap.": "প্রতিশ্রুতির চেয়ে বেশি দেওয়া যেতে পারে। প্রতিশ্রুতি একটি প্রত্যাশা, সর্বোচ্চ সীমা নয়।", "Payment method": "পেমেন্টের পদ্ধতি", "Cash": "নগদ", "UPI": "ইউপিআই", "Bank transfer": "ব্যাংক ট্রান্সফার", "Transaction reference": "লেনদেনের রেফারেন্স", "Note": "নোট", "Choose a donor to continue": "এগোতে একজন দাতা বেছে নিন", "Submit": "জমা দিন", "Saving securely…": "নিরাপদে সংরক্ষণ হচ্ছে…", "Cancel": "বাতিল", "Next": "পরের", "Status": "অবস্থা", "Amount": "পরিমাণ", "Donor": "দাতা", "Entry": "এন্ট্রি", "Open receipt": "রসিদ খুলুন", "Open acknowledgement": "স্বীকৃতিপত্র খুলুন", "Collect next": "পরের সংগ্রহ করুন", "Choose a festival to begin.": "শুরু করতে একটি উৎসব বেছে নিন।", "No festival selected": "কোনো উৎসব বাছাই করা হয়নি", "Choose an active festival in the top bar before recording a donation.": "অনুদান নথিভুক্ত করার আগে উপরের বার থেকে একটি সক্রিয় উৎসব বেছে নিন।",
  "Related screens": "সম্পর্কিত পেজ", "Continue with a connected workflow.": "পরবর্তী কাজের জন্য সংযুক্ত পেজে যান।", "Search records": "রেকর্ড খুঁজুন", "All statuses": "সব অবস্থা", "Pending": "অপেক্ষমাণ", "Approved": "অনুমোদিত", "Rejected": "প্রত্যাখ্যাত", "Request details": "অনুরোধের বিবরণ", "Submitted by": "জমা দিয়েছেন", "Reviewed by": "পর্যালোচনা করেছেন", "Reason": "কারণ", "Paid": "পরিশোধিত", "Awaiting review": "পর্যালোচনার অপেক্ষায়", "Still due": "এখনও বাকি", "Available to pay now": "এখন পরিশোধযোগ্য", "Record installment": "কিস্তি নথিভুক্ত করুন", "Voucher": "ভাউচার", "Back to list": "তালিকায় ফিরুন", "Open approvals": "অনুমোদন পেজ খুলুন", "Request not found": "অনুরোধ পাওয়া যায়নি", "Choose a festival": "একটি উৎসব বেছে নিন", "Requests are grouped by festival.": "অনুরোধগুলি উৎসব অনুযায়ী সাজানো।", "Page not found": "পেজ পাওয়া যায়নি", "Access restricted": "প্রবেশ সীমাবদ্ধ", "Your role does not have access to this screen.": "আপনার ভূমিকার এই পেজে প্রবেশাধিকার নেই।", "Back to Home": "হোমে ফিরুন", "Open My records": "আমার রেকর্ড খুলুন", "Back to reports": "রিপোর্টে ফিরুন", "Open workspace": "কর্মক্ষেত্র খুলুন", "Related screens": "সম্পর্কিত পেজ", "More": "আরও",
  "Account": "অ্যাকাউন্ট", "People & access": "ব্যবহারকারী ও প্রবেশাধিকার", "Festival finance": "উৎসবের হিসাব", "Collections": "সংগ্রহ", "Reports & control": "রিপোর্ট ও নিয়ন্ত্রণ", "Records & requests": "রেকর্ড ও অনুরোধ", "Sign in": "সাইন ইন", "Register": "নিবন্ধন", "Permissions": "অনুমতি", "Audit log": "অডিট লগ", "Settings": "সেটিংস", "Security": "নিরাপত্তা", "Backups": "ব্যাকআপ", "Reconciliation": "হিসাব মিলানো", "Submissions": "জমা দেওয়া তালিকা", "Refunds": "ফেরত", "Festival closing": "উৎসব সমাপ্তি", "Receipt": "রসিদ", "New festival": "নতুন উৎসব", "Change password": "পাসওয়ার্ড পরিবর্তন", "Agreements to pay": "পেমেন্ট চুক্তি", "Vendor payment": "বিক্রেতাকে পেমেন্ট", "Other income": "অন্যান্য আয়", "In-kind gift": "বস্তুগত উপহার", "Transfer": "স্থানান্তর", "Access denied": "প্রবেশাধিকার নেই", "Create a festival": "উৎসব তৈরি করুন", "Festival list": "উৎসবের তালিকা", "Create a festival to begin collecting.": "সংগ্রহ শুরু করতে একটি উৎসব তৈরি করুন।", "Open": "খুলুন", "Year": "বছর", "Start date": "শুরুর তারিখ", "End date": "শেষ তারিখ", "Festival name": "উৎসবের নাম", "The selected festival is shown in the top bar.": "বাছাই করা উৎসবটি উপরের বারে দেখা যাবে।", "Return to Home": "হোমে ফিরুন", "Explore more tools": "আরও টুল দেখুন", "Showing tools available for your role.": "আপনার ভূমিকার জন্য উপলভ্য টুল দেখানো হচ্ছে।", "Search more tools": "আরও টুল খুঁজুন", "No matching tools": "কোনো টুল মেলেনি", "Try a different tool name.": "অন্য টুলের নাম দিয়ে চেষ্টা করুন।",
  "Member": "সদস্য", "Cashier": "ক্যাশিয়ার", "Committee": "কমিটি", "Super Admin": "সুপার অ্যাডমিন", "Active": "সক্রিয়", "Inactive": "নিষ্ক্রিয়", "Blocked": "ব্লক করা", "Archived": "আর্কাইভ করা", "Verified": "যাচাইকৃত", "Removed": "সরানো হয়েছে", "Up": "বেশি", "Create account": "অ্যাকাউন্ট তৈরি করুন", "Search": "খুঁজুন", "Loading": "লোড হচ্ছে", "Loading your club workspace": "আপনার ক্লাব কর্মক্ষেত্র লোড হচ্ছে", "Opening your club workspace": "আপনার ক্লাব কর্মক্ষেত্র খোলা হচ্ছে", "Opening password setup": "পাসওয়ার্ড সেটআপ খোলা হচ্ছে", "Notifications, unread": "বিজ্ঞপ্তি, অপঠিত", "Profile for": "এর প্রোফাইল",
}`.replace(/,\s*}/g, "}")) as Record<string, string>;

const catalogBengali = JSON.parse(String.raw`{
  "Main navigation": "প্রধান নেভিগেশন", "Namaskar": "নমস্কার", "approved entries": "অনুমোদিত এন্ট্রি", "Approved collections": "অনুমোদিত সংগ্রহ", "Total": "মোট", "receipt": "রসিদ", "for": "এর জন্য", "unread": "অপঠিত", "tools": "টি টুল", "Donor pages": "দাতাদের পৃষ্ঠা", "Donor directory pages": "দাতাদের তালিকার পৃষ্ঠা", "Donor name, locality or phone": "দাতার নাম, এলাকা বা ফোন", "Add mobile number": "মোবাইল নম্বর যোগ করুন", "Browse all active donors 10 at a time, or search by typing at least 2 characters.": "সক্রিয় সব দাতাকে প্রতি পাতায় ১০ জন করে দেখুন, অথবা খুঁজতে অন্তত ২টি অক্ষর লিখুন।", "No records to show": "দেখানোর মতো কোনো রেকর্ড নেই", "There are no records for this festival yet.": "এই উৎসবের জন্য এখনও কোনো রেকর্ড নেই।", "Select an option": "একটি বিকল্প বেছে নিন", "Filter and review entries for the selected festival.": "বাছাই করা উৎসবের এন্ট্রি ফিল্টার করে পর্যালোচনা করুন।", "Filter by status": "অবস্থা অনুযায়ী ফিল্টার করুন", "Search commitments, budgets, vendors…": "প্রতিশ্রুতি, বাজেট বা বিক্রেতা খুঁজুন…", "Additional tools for your festival workspace.": "আপনার উৎসবের কর্মক্ষেত্রের অতিরিক্ত টুল।",
  "Add agreement": "চুক্তি যোগ করুন", "Add member": "সদস্য যোগ করুন", "Add vendor agreement": "বিক্রেতার চুক্তি যোগ করুন", "Add vendor": "বিক্রেতা যোগ করুন", "Agreements": "চুক্তি", "Agreements to pay": "পেমেন্ট চুক্তি", "Awaiting approval": "অনুমোদনের অপেক্ষায়", "Account inactive": "অ্যাকাউন্ট নিষ্ক্রিয়", "Cash handover": "নগদ হস্তান্তর", "Cash register": "নগদ রেজিস্টার", "Categories": "বিভাগ", "Change mobile number": "মোবাইল নম্বর পরিবর্তন", "Change mobile": "মোবাইল পরিবর্তন", "Club settings": "ক্লাব সেটিংস", "Connection interrupted": "সংযোগ বিচ্ছিন্ন হয়েছে", "Connection issue": "সংযোগে সমস্যা", "Count cash": "নগদ গুনুন", "Count physical cash": "হাতে থাকা নগদ গুনুন", "Create collection submission": "সংগ্রহের তালিকা জমা দিন", "Create submission": "জমা তৈরি করুন", "Edit budget": "বাজেট সম্পাদনা", "Expense categories": "খরচের বিভাগ", "Expense voucher": "খরচের ভাউচার", "Fund transfer": "তহবিল স্থানান্তর", "Funds overview": "তহবিলের সারাংশ", "Merge donors": "দাতাদের রেকর্ড এক করুন", "Merge duplicate donors": "ডুপ্লিকেট দাতার রেকর্ড এক করুন", "Online checks": "অনলাইন পেমেন্ট যাচাই", "Online payment checks": "অনলাইন পেমেন্ট যাচাই", "Opening balance": "প্রারম্ভিক ব্যালেন্স", "Plan festival spending": "উৎসবের খরচ পরিকল্পনা করুন", "Receipt lookup": "রসিদ খুঁজুন", "Report detail": "রিপোর্টের বিবরণ", "Reversal": "লেনদেন বাতিল", "Review entry": "এন্ট্রি পর্যালোচনা", "Roles & permissions": "ভূমিকা ও অনুমতি", "Set commitment": "প্রতিশ্রুতি নির্ধারণ করুন", "Set donor commitment": "দাতার প্রতিশ্রুতি নির্ধারণ করুন", "Transaction reversal": "লেনদেন বাতিল", "Voucher": "ভাউচার",
  "Festival balance, recent activity and quick actions.": "উৎসবের ব্যালেন্স, সাম্প্রতিক কাজ এবং দ্রুত পদক্ষেপ।", "Record a donation and add a donor.": "অনুদান নথিভুক্ত করুন এবং দাতা যোগ করুন।", "Review your recorded donations and acknowledgements.": "আপনার নথিভুক্ত অনুদান ও স্বীকৃতিপত্র দেখুন।", "Search the reusable donor directory.": "পুনরায় ব্যবহারযোগ্য দাতাদের তালিকা খুঁজুন।", "Track donor pledges and amounts received.": "দাতার প্রতিশ্রুতি ও পাওয়া অর্থের হিসাব রাখুন।", "Independently review donations and membership requests.": "অনুদান ও সদস্যপদের অনুরোধ আলাদাভাবে পর্যালোচনা করুন।", "Record and review festival expenses.": "উৎসবের খরচ নথিভুক্ত ও পর্যালোচনা করুন।", "Open financial, donor and festival reports.": "আর্থিক, দাতা ও উৎসবের রিপোর্ট খুলুন।", "Create users and manage account access.": "ব্যবহারকারী তৈরি ও অ্যাকাউন্টের প্রবেশাধিকার পরিচালনা করুন।", "Browse every screen in the club workspace.": "ক্লাবের কর্মক্ষেত্রের সব পেজ দেখুন।", "Reconcile collections handed in by cashiers.": "ক্যাশিয়ারের জমা দেওয়া সংগ্রহের হিসাব মিলান।", "Create and switch between festival years.": "উৎসবের বছর তৈরি করুন এবং বদলান।", "Update your name and address.": "আপনার নাম ও ঠিকানা আপডেট করুন।", "Read club and account updates.": "ক্লাব ও অ্যাকাউন্টের আপডেট পড়ুন।", "Browse club members and their roles.": "ক্লাবের সদস্য ও তাঁদের ভূমিকা দেখুন।", "Manage vendors and payment details.": "বিক্রেতা ও পেমেন্টের তথ্য পরিচালনা করুন।", "Set spending plans for festival categories.": "উৎসবের খরচের বিভাগ অনুযায়ী পরিকল্পনা নির্ধারণ করুন।", "Review cash, bank and fund movements.": "নগদ, ব্যাংক ও তহবিলের লেনদেন দেখুন।", "Review the history of important club actions.": "ক্লাবের গুরুত্বপূর্ণ কাজের ইতিহাস দেখুন।", "Configure club details and collection rules.": "ক্লাবের তথ্য ও সংগ্রহের নিয়ম সাজান।", "Review sign-in safety and account locks.": "সাইন-ইন নিরাপত্তা ও অ্যাকাউন্ট লক দেখুন।", "Review database backup and restore status.": "ডেটাবেস ব্যাকআপ ও পুনরুদ্ধারের অবস্থা দেখুন।", "Review what each club role can do.": "প্রতিটি ক্লাবের ভূমিকার অনুমতিগুলি দেখুন।", "Request membership in the club.": "ক্লাবের সদস্যপদের জন্য আবেদন করুন।", "Compare expected cash with physical counts.": "প্রত্যাশিত নগদের সঙ্গে হাতে গোনা নগদ মিলিয়ে দেখুন।", "Track collection batches submitted for review.": "পর্যালোচনার জন্য জমা দেওয়া সংগ্রহের তালিকা দেখুন।", "Request and review donation refunds.": "অনুদান ফেরতের আবেদন ও পর্যালোচনা করুন।", "Check outstanding items before closing a festival.": "উৎসব শেষ করার আগে বাকি কাজগুলি পরীক্ষা করুন।", "Create a reusable donor record.": "পুনরায় ব্যবহারের জন্য দাতার রেকর্ড তৈরি করুন।", "Prepare an expense for review.": "পর্যালোচনার জন্য খরচের অনুরোধ প্রস্তুত করুন।", "Record a payment to a festival vendor.": "উৎসবের বিক্রেতাকে দেওয়া পেমেন্ট নথিভুক্ত করুন।", "Record income outside donor collections.": "দাতার অনুদানের বাইরের আয় নথিভুক্ত করুন।", "Record donated goods or services.": "দান করা জিনিস বা পরিষেবা নথিভুক্ত করুন।", "Move funds between club accounts or festivals.": "ক্লাবের অ্যাকাউন্ট বা উৎসবের মধ্যে তহবিল স্থানান্তর করুন।", "Set a new password for your account.": "আপনার অ্যাকাউন্টের নতুন পাসওয়ার্ড সেট করুন।", "Open an approved donation receipt.": "অনুমোদিত অনুদানের রসিদ খুলুন।", "Agree vendor costs before collections, then track paid, pending and remaining installments.": "সংগ্রহ শুরুর আগে বিক্রেতার খরচ ঠিক করুন, তারপর পরিশোধিত, অপেক্ষমাণ ও বাকি কিস্তির হিসাব রাখুন।", "Agree the total cost with a vendor before or during the festival.": "উৎসবের আগে বা চলাকালীন বিক্রেতার সঙ্গে মোট খরচ ঠিক করুন।", "Committee members can plan expected costs for sound, decoration and other services before payment.": "কমিটির সদস্যরা পেমেন্টের আগে সাউন্ড, সাজসজ্জা ও অন্যান্য পরিষেবার সম্ভাব্য খরচ পরিকল্পনা করতে পারেন।",
  "Commitments": "প্রতিশ্রুতি", "Confirmations": "নিশ্চিতকরণ", "Donor profile": "দাতার প্রোফাইল", "Edit donor": "দাতার তথ্য সম্পাদনা", "Festivals": "উৎসবসমূহ", "In-kind gift": "বস্তুগত উপহার", "Member details": "সদস্যের বিবরণ", "Merge duplicate donors": "ডুপ্লিকেট দাতার রেকর্ড এক করুন", "New festival": "নতুন উৎসব", "Permissions": "অনুমতি", "Profile": "প্রোফাইল", "Register": "নিবন্ধন", "Vendors": "বিক্রেতা", "Description": "বিবরণ", "Category": "বিভাগ", "Amount (₹)": "পরিমাণ (₹)", "Vendor": "বিক্রেতা", "Scope": "কাজের বিবরণ", "Agreed amount": "সম্মত পরিমাণ", "Agreed total (₹)": "মোট সম্মত অর্থ (₹)", "Due date": "শেষ তারিখ", "Work or service": "কাজ বা পরিষেবা", "Final due date": "চূড়ান্ত পরিশোধের তারিখ", "Proof or invoice": "প্রমাণ বা বিল", "Proof of payment": "পেমেন্টের প্রমাণ", "Supporting proof": "সহায়ক প্রমাণ", "Reason for refund": "ফেরতের কারণ", "Original receipt or entry number": "মূল রসিদ বা এন্ট্রি নম্বর", "Paid from": "যে অ্যাকাউন্ট থেকে দেওয়া হয়েছে", "Received into": "যে অ্যাকাউন্টে জমা হয়েছে", "Payment reference": "পেমেন্ট রেফারেন্স", "Donor name": "দাতার নাম", "Search donor name": "দাতার নাম খুঁজুন", "Search requests": "অনুরোধ খুঁজুন", "All statuses": "সব অবস্থা", "Submitted by": "জমা দিয়েছেন", "Created by": "তৈরি করেছেন", "Date": "তারিখ", "Role": "ভূমিকা", "Name": "নাম", "Phone": "ফোন", "Address": "ঠিকানা", "Reason for reversal": "লেনদেন বাতিলের কারণ", "Service or spending category": "পরিষেবা বা খরচের বিভাগ", "Planned amount (₹)": "পরিকল্পিত পরিমাণ (₹)", "Expected payment date": "সম্ভাব্য পেমেন্টের তারিখ", "Purpose or scope": "উদ্দেশ্য বা কাজের বিবরণ", "Quantity": "পরিমাণ", "Estimated value (₹)": "আনুমানিক মূল্য (₹)", "Cash box": "নগদ বাক্স", "Club bank": "ক্লাবের ব্যাংক", "Sound system": "সাউন্ড সিস্টেম", "Sound decorator": "সাউন্ড ডেকোরেটর", "Decorations": "সাজসজ্জা", "Lighting": "আলো", "Food": "খাবার", "Venue": "স্থান", "Transport": "যাতায়াত", "Other": "অন্যান্য", "Select a festival to view this request.": "এই অনুরোধ দেখতে একটি উৎসব বেছে নিন।", "Current overview": "বর্তমান সারাংশ", "Verified values only": "শুধু যাচাইকৃত হিসাব", "Next steps": "পরবর্তী পদক্ষেপ", "No verified totals available": "যাচাইকৃত মোট হিসাব পাওয়া যায়নি", "The current API does not provide the balances needed for this summary.": "এই সারাংশের জন্য প্রয়োজনীয় ব্যালেন্স API থেকে পাওয়া যায়নি।",
}`.replace(/,\s*}/g, "}")) as Record<string, string>;

const extraBengali = JSON.parse(String.raw`{
  "Pending approval": "অনুমোদনের অপেক্ষায়", "Open report": "রিপোর্ট খুলুন", "Festival summary": "উৎসবের সারাংশ", "A quick donation snapshot. Open a report below for expenses, budgets, vendor dues, refunds and collections.": "অনুদানের সংক্ষিপ্ত হিসাব। খরচ, বাজেট, বিক্রেতার বকেয়া, ফেরত ও সংগ্রহ দেখতে নিচের রিপোর্ট খুলুন।", "Select a festival from the top bar to view its totals.": "মোট হিসাব দেখতে উপরের বার থেকে একটি উৎসব বেছে নিন।", "Available report types": "উপলভ্য রিপোর্টের ধরন", "Choose the view you need for the selected festival.": "বাছাই করা উৎসবের জন্য প্রয়োজনীয় রিপোর্ট বেছে নিন।", "Financial summary": "আর্থিক সারাংশ", "Approved donations, expenses and pending reviews.": "অনুমোদিত অনুদান, খরচ ও অপেক্ষমাণ পর্যালোচনা।", "Daily collections": "দৈনিক সংগ্রহ", "Donation totals grouped by collection date.": "সংগ্রহের তারিখ অনুযায়ী অনুদানের মোট হিসাব।", "Cash and bank requests": "নগদ ও ব্যাংকের অনুরোধ", "Approved fund request amounts grouped by account.": "অ্যাকাউন্ট অনুযায়ী অনুমোদিত তহবিল অনুরোধের মোট।", "Collector dues": "সংগ্রাহকের বকেয়া", "Cash handovers that are still outstanding.": "এখনও জমা না দেওয়া নগদ হস্তান্তর।", "Locality totals": "এলাকা অনুযায়ী মোট", "Approved contributions grouped by donor locality.": "দাতার এলাকা অনুযায়ী অনুমোদিত অবদান।", "Budget vs actual": "বাজেট বনাম প্রকৃত খরচ", "Spending progress by category.": "বিভাগ অনুযায়ী খরচের অগ্রগতি।", "Vendor dues": "বিক্রেতার বকেয়া", "Agreement amounts and payments due.": "চুক্তির পরিমাণ ও বাকি পেমেন্ট।", "Donor history": "দাতার ইতিহাস", "Approved contribution history for each donor.": "প্রতিটি দাতার অনুমোদিত অবদানের ইতিহাস।", "Refunds & reversals": "ফেরত ও বাতিল লেনদেন", "Refund requests and transaction reversals.": "ফেরতের অনুরোধ ও লেনদেন বাতিল।", "Annual summary": "বার্ষিক সারাংশ", "Festival balances across the selected year.": "বাছাই করা বছরের উৎসবগুলির ব্যালেন্স।", "Debit & credit ledger": "জমা ও খরচের খতিয়ান", "View donation, expense, payment and fund movements.": "অনুদান, খরচ, পেমেন্ট ও তহবিলের লেনদেন দেখুন।", "A quick donation snapshot. Open a report below for expenses, budgets, vendor dues, refunds and collections.": "অনুদানের সংক্ষিপ্ত হিসাব। খরচ, বাজেট, বিক্রেতার বকেয়া, ফেরত ও সংগ্রহ দেখতে নিচের রিপোর্ট খুলুন।", "Key workflows": "প্রধান কাজের পেজ", "Main pages for collections, festival finance, reports, and account management. Supporting forms are linked from these pages.": "সংগ্রহ, উৎসবের হিসাব, রিপোর্ট ও অ্যাকাউন্ট পরিচালনার প্রধান পেজ। অতিরিক্ত ফর্মগুলি এই পেজগুলির সঙ্গে যুক্ত।", "Search screen gallery": "পেজ গ্যালারি খুঁজুন", "Search by page or topic": "পেজ বা বিষয় দিয়ে খুঁজুন", "shown": "দেখানো হচ্ছে", "PENDING APPROVAL": "অনুমোদনের অপেক্ষায়", "OVERPAID": "অতিরিক্ত জমা", "NO ROLE": "কোনো ভূমিকা নেই", "Search requests": "অনুরোধ খুঁজুন", "The selected festival is shown in the top bar.": "বাছাই করা উৎসবটি উপরের বারে দেখা যাবে।",
}`.replace(/,\s*}/g, "}")) as Record<string, string>;

const authBengali: Record<string, string> = {
  "Welcome back": "আবার স্বাগতম", "Sign in to your club fund workspace.": "আপনার ক্লাবের তহবিল কর্মক্ষেত্রে সাইন ইন করুন।", "Password": "পাসওয়ার্ড", "Signing in…": "সাইন ইন হচ্ছে…", "New to the club?": "ক্লাবে নতুন?", "Request membership": "সদস্যপদের আবেদন করুন", "Request received": "আবেদন পাওয়া গেছে", "The Committee will review your membership request. You can sign in after it is approved.": "কমিটি আপনার সদস্যপদের আবেদন পর্যালোচনা করবে। অনুমোদনের পর সাইন ইন করতে পারবেন।", "Your account is pending approval.": "আপনার অ্যাকাউন্ট অনুমোদনের অপেক্ষায় আছে।", "Back to sign in": "সাইন-ইনে ফিরুন", "Join your club": "আপনার ক্লাবে যোগ দিন", "Share your details with the Committee. No email or verification code is needed.": "কমিটিকে আপনার তথ্য দিন। ইমেল বা যাচাইকরণ কোড লাগবে না।", "Confirm password": "পাসওয়ার্ড নিশ্চিত করুন", "Sending request…": "আবেদন পাঠানো হচ্ছে…", "Already a member?": "ইতিমধ্যে সদস্য?", "Set a new password": "নতুন পাসওয়ার্ড সেট করুন", "Change the temporary password before opening your workspace.": "কর্মক্ষেত্র খোলার আগে অস্থায়ী পাসওয়ার্ডটি বদলান।", "Current password": "বর্তমান পাসওয়ার্ড", "New password": "নতুন পাসওয়ার্ড", "Confirm new password": "নতুন পাসওয়ার্ড নিশ্চিত করুন", "The passwords do not match.": "পাসওয়ার্ড দুটি মেলেনি।", "The new passwords do not match.": "নতুন পাসওয়ার্ড দুটি মেলেনি।", "Could not sign in. Check your connection and try again.": "সাইন ইন করা যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।", "Could not send your request. Try again.": "আবেদন পাঠানো যায়নি। আবার চেষ্টা করুন।", "Could not change the password.": "পাসওয়ার্ড বদলানো যায়নি।",
};

const googleBengali: Record<string, string> = {
  "or": "অথবা",
  "Continue with Google": "Google দিয়ে চালিয়ে যান",
  "This Google account is not linked to a club account.": "এই Google অ্যাকাউন্টটি কোনো ক্লাব অ্যাকাউন্টের সঙ্গে যুক্ত নয়।",
  "Use a Google account with a verified email address.": "যাচাইকৃত ইমেল ঠিকানা-সহ Google অ্যাকাউন্ট ব্যবহার করুন।",
  "Google sign-in could not be completed. Try again.": "Google দিয়ে সাইন-ইন সম্পন্ন হয়নি। আবার চেষ্টা করুন।",
  "Google sign-in could not be checked.": "Google সাইন-ইনের অবস্থা যাচাই করা যায়নি।",
  "Google sign-in": "Google সাইন-ইন",
  "Connect Google to sign in to this existing club account.": "এই বিদ্যমান ক্লাব অ্যাকাউন্টে সাইন-ইন করতে Google যুক্ত করুন।",
  "Connected": "যুক্ত",
  "Connecting…": "যুক্ত হচ্ছে…",
  "Link Google account": "Google অ্যাকাউন্ট যুক্ত করুন",
  "Google sign-in is only available after linking while signed in. It never creates a new club account.": "সাইন-ইন থাকা অবস্থায় Google যুক্ত করলেই Google দিয়ে সাইন-ইন করা যাবে। এতে নতুন ক্লাব অ্যাকাউন্ট তৈরি হয় না।",
  "Google account linked successfully.": "Google অ্যাকাউন্ট সফলভাবে যুক্ত হয়েছে।",
  "Google account could not be linked. Sign in again and retry.": "Google অ্যাকাউন্ট যুক্ত করা যায়নি। আবার সাইন-ইন করে চেষ্টা করুন।",
  "Google account could not be linked. Try again.": "Google অ্যাকাউন্ট যুক্ত করা যায়নি। আবার চেষ্টা করুন।",
  "Google account status could not be loaded.": "Google অ্যাকাউন্টের অবস্থা লোড করা যায়নি।",
  "Google sign-in is not configured yet.": "Google সাইন-ইন এখনও কনফিগার করা হয়নি।",
  "Register with Google": "Google দিয়ে নিবন্ধন করুন",
  "Opening Google…": "Google খোলা হচ্ছে…",
  "Google registration is not configured yet.": "Google দিয়ে নিবন্ধন এখনও কনফিগার করা হয়নি।",
  "or register with mobile and password": "অথবা মোবাইল ও পাসওয়ার্ড দিয়ে নিবন্ধন করুন",
  "Complete your membership request with a verified Google account.": "যাচাইকৃত Google অ্যাকাউন্ট দিয়ে সদস্যপদের আবেদন সম্পূর্ণ করুন।",
  "Google account verified": "Google অ্যাকাউন্ট যাচাই হয়েছে",
  "Your membership remains pending until the Committee approves it.": "কমিটি অনুমোদন না করা পর্যন্ত আপনার সদস্যপদ অপেক্ষমাণ থাকবে।",
  "Google registration could not be completed. Try again.": "Google দিয়ে নিবন্ধন সম্পন্ন হয়নি। আবার চেষ্টা করুন।",
  "Google registration status could not be checked.": "Google নিবন্ধনের অবস্থা যাচাই করা যায়নি।",
  "Google registration could not be started. Try again.": "Google দিয়ে নিবন্ধন শুরু করা যায়নি। আবার চেষ্টা করুন।",
  "This Google account already has a club account. Sign in instead.": "এই Google অ্যাকাউন্টের জন্য ইতিমধ্যে একটি ক্লাব অ্যাকাউন্ট আছে। সাইন-ইন করুন।",
};

const accountBengali: Record<string, string> = {
  "Your profile": "আপনার প্রোফাইল", "Keep your club account details current.": "আপনার ক্লাব অ্যাকাউন্টের তথ্য হালনাগাদ রাখুন।", "Profile details saved.": "প্রোফাইলের তথ্য সংরক্ষিত হয়েছে।", "Member since": "সদস্য হয়েছেন", "Last sign in": "শেষ সাইন-ইন", "Not available": "উপলভ্য নয়", "To change your mobile number, ask a Super Admin to verify the new number first.": "মোবাইল নম্বর বদলাতে সুপার অ্যাডমিনকে নতুন নম্বরটি যাচাই করতে বলুন।", "Personal details": "ব্যক্তিগত তথ্য", "Your name appears on collection records and club activity.": "সংগ্রহের রেকর্ড ও ক্লাবের কার্যকলাপে আপনার নাম দেখা যাবে।", "Add your address (optional)": "ঠিকানা লিখুন (ঐচ্ছিক)", "Save profile": "প্রোফাইল সংরক্ষণ করুন", "Update the password for this account.": "এই অ্যাকাউন্টের পাসওয়ার্ড আপডেট করুন।", "See club updates and account activity.": "ক্লাবের আপডেট ও অ্যাকাউন্টের কার্যকলাপ দেখুন।", "Light theme": "হালকা থিম", "Dark theme": "গাঢ় থিম", "Switch the workspace appearance on this device.": "এই ডিভাইসে কর্মক্ষেত্রের চেহারা বদলান।",
  "Updates about membership, collections, and your account.": "সদস্যপদ, সংগ্রহ ও আপনার অ্যাকাউন্টের আপডেট।", "You’re all caught up": "সব আপডেট দেখা হয়ে গেছে", "New club updates will appear here.": "ক্লাবের নতুন আপডেট এখানে দেখা যাবে।", "Your inbox": "আপনার ইনবক্স", "Everything has been read.": "সব বিজ্ঞপ্তি পড়া হয়েছে।", "Mark all read": "সব পড়া হয়েছে হিসেবে চিহ্নিত করুন", "unread update": "অপঠিত আপডেট", "unread updates": "অপঠিত আপডেট", "Unread": "অপঠিত", "Open update": "আপডেট খুলুন", "Mark as read": "পড়া হয়েছে হিসেবে চিহ্নিত করুন", "Could not load your notifications.": "বিজ্ঞপ্তি লোড করা যায়নি।", "Could not mark this notification as read.": "বিজ্ঞপ্তিটি পড়া হয়েছে হিসেবে চিহ্নিত করা যায়নি।", "Could not update your notifications.": "বিজ্ঞপ্তি আপডেট করা যায়নি।",
  "My records": "আমার রেকর্ড", "Collection records": "সংগ্রহের রেকর্ড", "Your collection history": "আপনার সংগ্রহের ইতিহাস", "Your records are grouped by festival.": "আপনার রেকর্ড উৎসব অনুযায়ী সাজানো।", "Festival entries": "উৎসবের এন্ট্রি", "Recent entries": "সাম্প্রতিক এন্ট্রি", "No entries in this festival yet": "এই উৎসবে এখনও কোনো এন্ট্রি নেই", "Payments you record will appear here for follow-up and receipts.": "নথিভুক্ত পেমেন্টগুলি পরে দেখা ও রসিদ খোলার জন্য এখানে থাকবে।", "Acknowledgement — not a receipt": "স্বীকৃতিপত্র — এটি রসিদ নয়", "View": "দেখুন", "shown": "দেখানো হচ্ছে",
  "Pending approvals": "অপেক্ষমাণ অনুমোদন", "Review membership requests independently.": "সদস্যপদের আবেদন আলাদাভাবে পর্যালোচনা করুন।", "oldest entries first": "পুরোনো এন্ট্রি আগে", "Review financial entries independently.": "আর্থিক এন্ট্রিগুলি আলাদাভাবে পর্যালোচনা করুন।", "Donations": "অনুদান", "Membership": "সদস্যপদ", "Handovers": "হস্তান্তর", "Payments": "পেমেন্ট", "Online": "অনলাইন", "Closing": "সমাপ্তি", "Reversals": "বাতিল লেনদেন", "Roles": "ভূমিকা", "In-kind": "বস্তুগত", "Review categories": "পর্যালোচনার বিভাগ", "Request received": "আবেদন পাওয়া গেছে", "Phone number was not verified by code. Confirm you know this person before approving.": "ফোন নম্বরটি কোড দিয়ে যাচাই করা হয়নি। অনুমোদনের আগে নিশ্চিত হোন যে আপনি এই ব্যক্তিকে চেনেন।", "Reason for rejection": "প্রত্যাখ্যানের কারণ", "Approve member": "সদস্য অনুমোদন করুন", "Confirm rejection": "প্রত্যাখ্যান নিশ্চিত করুন", "You cannot approve your own request.": "নিজের আবেদন আপনি অনুমোদন করতে পারবেন না।", "No pending membership requests": "সদস্যপদের কোনো অপেক্ষমাণ আবেদন নেই", "New applicants will appear here.": "নতুন আবেদনকারীদের এখানে দেখা যাবে।", "Requests are grouped by festival.": "অনুরোধগুলি উৎসব অনুযায়ী সাজানো।", "Loading requests": "অনুরোধ লোড হচ্ছে", "Review request details": "পর্যালোচনার অনুরোধের বিবরণ", "Nothing waiting for review": "পর্যালোচনার জন্য কিছু অপেক্ষমাণ নেই", "Your queue is caught up for this category.": "এই বিভাগের সব অনুরোধ পর্যালোচনা করা হয়েছে।", "Donation reviews are grouped by festival.": "অনুদান পর্যালোচনাগুলি উৎসব অনুযায়ী সাজানো।", "You cannot review a payment you recorded or collected.": "আপনার নথিভুক্ত বা সংগ্রহ করা পেমেন্ট আপনি পর্যালোচনা করতে পারবেন না।", "Approval creates the receipt.": "অনুমোদনের পর রসিদ তৈরি হবে।", "All caught up": "সব পর্যালোচনা সম্পন্ন", "There are no donation entries waiting for review.": "পর্যালোচনার জন্য কোনো অনুদান এন্ট্রি অপেক্ষমাণ নেই।", "Payment method": "পেমেন্টের পদ্ধতি", "Transaction reference": "লেনদেনের রেফারেন্স", "Approve": "অনুমোদন করুন", "Reject": "প্রত্যাখ্যান করুন", "Saving…": "সংরক্ষণ হচ্ছে…",
};

const adminBengali: Record<string, string> = {
  "Manage club accounts and review system access.": "ক্লাব অ্যাকাউন্ট পরিচালনা ও সিস্টেমের প্রবেশাধিকার পর্যালোচনা করুন।", "Active users": "সক্রিয় ব্যবহারকারী", "Locked sign-ins": "লক হওয়া সাইন-ইন", "Database": "ডেটাবেস", "Access overview": "প্রবেশাধিকারের সারাংশ", "Staffing checks": "দায়িত্বপ্রাপ্তদের যাচাই", "Active Super Admins": "সক্রিয় সুপার অ্যাডমিন", "Active Cashiers": "সক্রিয় ক্যাশিয়ার", "Keep at least one Super Admin active. The last active account cannot be blocked.": "অন্তত একজন সুপার অ্যাডমিনকে সক্রিয় রাখুন। শেষ সক্রিয় অ্যাকাউন্টটি ব্লক করা যাবে না।", "Club users": "ক্লাব ব্যবহারকারী", "Create accounts, review roles, and block access when needed.": "অ্যাকাউন্ট তৈরি করুন, ভূমিকা পর্যালোচনা করুন এবং প্রয়োজনে প্রবেশাধিকার ব্লক করুন।", "Close": "বন্ধ করুন", "Add user": "ব্যবহারকারী যোগ করুন", "Create a club account": "ক্লাব অ্যাকাউন্ট তৈরি করুন", "The new user signs in with the temporary password and sets a personal password.": "নতুন ব্যবহারকারী অস্থায়ী পাসওয়ার্ড দিয়ে সাইন ইন করে নিজের পাসওয়ার্ড সেট করবেন।", "10-digit number": "১০ সংখ্যার নম্বর", "Temporary password": "অস্থায়ী পাসওয়ার্ড", "8–64 characters. The user must change it at first sign in.": "৮–৬৪টি অক্ষর। প্রথম সাইন-ইনেই ব্যবহারকারীকে এটি বদলাতে হবে।", "Creating account…": "অ্যাকাউন্ট তৈরি হচ্ছে…", "Search club users": "ক্লাবের ব্যবহারকারী খুঁজুন", "Search name or mobile": "নাম বা মোবাইল দিয়ে খুঁজুন", "Filter by role": "ভূমিকা অনুযায়ী ফিল্টার", "All roles": "সব ভূমিকা", "Loading club users": "ক্লাবের ব্যবহারকারীদের তালিকা লোড হচ্ছে", "You": "আপনি", "Added": "যোগ করা হয়েছে", "Password setup required": "পাসওয়ার্ড সেটআপ প্রয়োজন", "You cannot block your own account": "নিজের অ্যাকাউন্ট ব্লক করা যাবে না", "Unblock": "আনব্লক করুন", "Block": "ব্লক করুন", "No matching accounts": "কোনো মিলে যাওয়া অ্যাকাউন্ট নেই", "Try a different search or filter.": "অন্য শব্দ দিয়ে খুঁজুন বা ফিল্টার বদলান।", "Your account can view the admin overview, but does not have permission to manage user accounts.": "আপনার অ্যাকাউন্টে অ্যাডমিন সারাংশ দেখা যায়, তবে ব্যবহারকারী অ্যাকাউন্ট পরিচালনার অনুমতি নেই।", "Workspace administration": "কর্মক্ষেত্র পরিচালনা", "Club management": "ক্লাব পরিচালনা", "Open the related people, festival and control screens.": "ব্যবহারকারী, উৎসব ও নিয়ন্ত্রণের সম্পর্কিত পেজ খুলুন।", "Browse club accounts by name, role and status.": "নাম, ভূমিকা ও অবস্থা অনুযায়ী ক্লাব অ্যাকাউন্ট খুঁজুন।", "Review role access boundaries.": "ভূমিকা অনুযায়ী প্রবেশাধিকারের সীমা দেখুন।", "Create and switch collection periods.": "সংগ্রহের সময়কাল তৈরি ও বদলান।", "Organize spending categories.": "খরচের বিভাগ সাজান।", "Review vendor and agreement screens.": "বিক্রেতা ও চুক্তির পেজ দেখুন।", "Review club configuration screens.": "ক্লাব সেটিংসের পেজ দেখুন।", "Review the audit history screen.": "অডিট ইতিহাসের পেজ দেখুন।", "Review access and account safety screens.": "প্রবেশাধিকার ও অ্যাকাউন্ট নিরাপত্তার পেজ দেখুন।", "Review backup and restore readiness.": "ব্যাকআপ ও পুনরুদ্ধারের প্রস্তুতি দেখুন।", "Version": "সংস্করণ", "Pending Approval": "অনুমোদনের অপেক্ষায়", "Committee": "কমিটি", "Cashier": "ক্যাশিয়ার", "Member": "সদস্য", "Super Admin": "সুপার অ্যাডমিন",
};

const festivalBengali: Record<string, string> = {
  "Keep each celebration and year’s activity in its own record.": "প্রতিটি উৎসব ও বছরের কাজের হিসাব আলাদা রাখুন।", "No festivals created": "কোনো উৎসব তৈরি হয়নি", "Create the first festival to begin collecting.": "সংগ্রহ শুরু করতে প্রথম উৎসবটি তৈরি করুন।", "The festival becomes the active collection period.": "এই উৎসবটি সক্রিয় সংগ্রহের সময়কাল হবে।", "Creating…": "তৈরি হচ্ছে…", "Could not create the festival.": "উৎসব তৈরি করা যায়নি।", "All statuses": "সব অবস্থা", "All roles": "সব ভূমিকা",
};

const workspaceDesignBengali: Record<string, string> = {
  "Club workspace": "ক্লাব কর্মক্ষেত্র",
  "Community fund management": "সম্প্রদায়ের তহবিল পরিচালনা",
  "Active festival": "সক্রিয় উৎসব",
  "Select a festival from the top bar": "উপরের বার থেকে একটি উৎসব বেছে নিন",
  "Overview": "সারসংক্ষেপ",
  "Operations": "কার্যক্রম",
  "Administration": "প্রশাসন",
  "CLUB FUND WORKSPACE": "ক্লাব তহবিল কর্মক্ষেত্র",
  "MADE FOR YOUR COMMUNITY": "আপনার সম্প্রদায়ের জন্য",
  "Every festival fund, in one calm workspace.": "উৎসবের তহবিল—সব এক কর্মক্ষেত্রে।",
  "Bring collections, approvals, and club finances together — with a clear view for every member.": "সংগ্রহ, অনুমোদন ও ক্লাবের হিসাব একত্রে রাখুন—প্রতিটি সদস্যের জন্য স্পষ্টভাবে।",
  "Festival workspace": "উৎসবের কর্মক্ষেত্র",
  "Everything in its place": "সবকিছু সুশৃঙ্খলভাবে",
  "Live": "সক্রিয়",
  "Clear records": "স্বচ্ছ হিসাব",
  "Secure access": "নিরাপদ প্রবেশাধিকার",
  "A shared place to keep the festival moving.": "উৎসবকে এগিয়ে নিতে সবার জন্য একটি যৌথ কর্মক্ষেত্র।",
  "MEMBER SIGN IN": "সদস্য সাইন-ইন",
  "Your club account is protected.": "আপনার ক্লাব অ্যাকাউন্ট সুরক্ষিত।",
};

const reportBengali: Record<string, string> = {
  "Financial summary": "আর্থিক সারাংশ",
  "Daily collections": "দৈনিক সংগ্রহ",
  "Cash and bank": "নগদ ও ব্যাংক",
  "Collector dues": "সংগ্রাহকের বকেয়া",
  "Locality totals": "এলাকা অনুযায়ী মোট",
  "Budget vs actual": "বাজেট বনাম প্রকৃত খরচ",
  "Vendor dues": "বিক্রেতার বকেয়া",
  "Donor history": "দাতার ইতিহাস",
  "Refunds & reversals": "ফেরত ও বাতিল লেনদেন",
  "Annual summary": "বার্ষিক সারাংশ",
  "Debit & credit ledger": "জমা ও খরচের খতিয়ান",
  "Measure": "পরিমাপ",
  "Amount / count": "পরিমাণ / সংখ্যা",
  "Entries": "এন্ট্রি",
  "Collected": "সংগ্রহ",
  "Account": "অ্যাকাউন্ট",
  "Approved fund request amounts": "অনুমোদিত তহবিল অনুরোধের পরিমাণ",
  "Pending handovers": "অপেক্ষমাণ হস্তান্তর",
  "Amount due": "বকেয়া পরিমাণ",
  "Donors": "দাতা",
  "Category": "বিভাগ",
  "Budget": "বাজেট",
  "Remaining": "অবশিষ্ট",
  "Vendor": "বিক্রেতা",
  "Agreement / service": "চুক্তি / পরিষেবা",
  "Agreed": "চুক্তিবদ্ধ পরিমাণ",
  "Paid": "পরিশোধিত",
  "Pending payment": "অপেক্ষমাণ পেমেন্ট",
  "Due": "বকেয়া",
  "Approved contributions": "অনুমোদিত অবদান",
  "Request": "অনুরোধ",
  "Festival": "উৎসব",
  "Approved collections": "অনুমোদিত সংগ্রহ",
  "Approved expenses": "অনুমোদিত খরচ",
  "Approved refunds": "অনুমোদিত ফেরত",
  "Entry": "এন্ট্রি",
  "Reference": "রেফারেন্স",
  "Details": "বিবরণ",
  "Recorded by": "নথিভুক্ত করেছেন",
  "Reviewed by": "পর্যালোচনা করেছেন",
  "Debit": "খরচ",
  "Credit": "জমা",
  "Approved donations (collected)": "অনুমোদিত অনুদান (সংগ্রহ)",
  "Other approved income (opening balance and other)": "অন্যান্য অনুমোদিত আয় (প্রারম্ভিক ব্যালেন্স ও অন্যান্য)",
  "Total income": "মোট আয়",
  "Approved vendor payments": "অনুমোদিত বিক্রেতা পেমেন্ট",
  "Total spending": "মোট ব্যয়",
  "Financial position": "আর্থিক অবস্থান",
  "Surplus": "উদ্বৃত্ত",
  "Deficit (loss)": "ঘাটতি (লোকসান)",
  "Break-even": "আয়-ব্যয় সমান",
  "Pending workflow requests (not counted)": "অপেক্ষমাণ অনুরোধ (হিসাবে ধরা হয়নি)",
  "Pending donations (not counted)": "অপেক্ষমাণ অনুদান (হিসাবে ধরা হয়নি)",
  "Available balance = approved donations + approved opening/other income - approved expenses - vendor payments - refunds. Pending items are excluded; handovers and transfers are internal movements. This operational balance is not a reconciled cash/bank statement.": "উপলভ্য ব্যালেন্স = অনুমোদিত অনুদান + অনুমোদিত প্রারম্ভিক/অন্যান্য আয় − অনুমোদিত খরচ − বিক্রেতাকে পেমেন্ট − ফেরত। অপেক্ষমাণ বিষয়গুলি হিসাবে ধরা হয় না; হস্তান্তর ও স্থানান্তর অভ্যন্তরীণ লেনদেন। এই কার্যকরী ব্যালেন্স নগদ/ব্যাংক হিসাবের সঙ্গে মিলিয়ে দেখা বিবরণী নয়।",
  "Values come from saved donation and reviewed request records. These operational summaries do not replace a reconciled cash or bank ledger.": "মানগুলি সংরক্ষিত অনুদান ও পর্যালোচিত অনুরোধের রেকর্ড থেকে নেওয়া। এই কার্যকরী সারাংশ নগদ বা ব্যাংকের সঙ্গে মিলিয়ে তৈরি খতিয়ানের বিকল্প নয়।",
  "Approved donation and fund income are credits. Approved expenses, vendor payments and refunds are debits. Pending items are shown with zero posted value. Handovers and account transfers appear on both sides because they move money internally. Cash-count reconciliation is not included.": "অনুমোদিত অনুদান ও তহবিলের আয় জমা হিসেবে দেখানো হয়। অনুমোদিত খরচ, বিক্রেতাকে পেমেন্ট ও ফেরত খরচ হিসেবে দেখানো হয়। অপেক্ষমাণ আইটেমের পোস্টকৃত মূল্য শূন্য দেখানো হয়। অভ্যন্তরীণভাবে অর্থ সরায় বলে হস্তান্তর ও অ্যাকাউন্ট স্থানান্তর দুই পাশেই দেখানো হয়। নগদ গণনার মিলকরণ এতে অন্তর্ভুক্ত নয়।",
  "Loading report": "রিপোর্ট লোড হচ্ছে",
  "Download CSV": "CSV ডাউনলোড করুন",
  "Save PDF": "PDF সংরক্ষণ করুন",
  "Showing": "দেখানো হচ্ছে",
  "No report rows yet": "এখনও কোনো রিপোর্টের সারি নেই",
  "Saved records will appear here as they are entered and reviewed.": "রেকর্ড সংরক্ষণ ও পর্যালোচনা হলে এখানে দেখা যাবে।",
  "Reports are grouped by festival.": "রিপোর্টগুলি উৎসব অনুযায়ী সাজানো।",
  "View saved report data for a selected festival.": "বাছাই করা উৎসবের সংরক্ষিত রিপোর্টের তথ্য দেখুন।",
  "Choose a live report for the selected festival.": "বাছাই করা উৎসবের জন্য বর্তমান রিপোর্ট বেছে নিন।",
  "Review verified cash and bank balances and the movements between them.": "যাচাইকৃত নগদ ও ব্যাংক ব্যালেন্স এবং সেগুলির লেনদেন পর্যালোচনা করুন।",
  "Report": "রিপোর্ট",
  "Festival year": "উৎসবের বছর",
  "Generated at": "তৈরির সময়",
  "Calculation basis": "হিসাবের ভিত্তি",
  "Donation": "অনুদান",
  "Expense": "খরচ",
  "Vendor payment": "বিক্রেতাকে পেমেন্ট",
  "Opening balance": "প্রারম্ভিক ব্যালেন্স",
  "Other income": "অন্যান্য আয়",
  "Account transfer": "অ্যাকাউন্ট স্থানান্তর",
  "Refund": "ফেরত",
  "Fund request": "তহবিলের অনুরোধ",
  "Cash handover": "নগদ হস্তান্তর",
  "Vendor agreement": "বিক্রেতার চুক্তি",
  "Planned budget": "পরিকল্পিত বাজেট",
  "Reversal request": "লেনদেন বাতিলের অনুরোধ",
  "Cash count": "নগদ গণনা",
  "In-kind gift": "বস্তুগত উপহার",
  "One-time payment (no agreement)": "এককালীন পেমেন্ট (কোনো চুক্তি নেই)",
  "Not provided": "দেওয়া হয়নি",
  "Link an existing shared donor": "আগে থেকে থাকা যৌথ দাতার প্রোফাইল যুক্ত করুন",
  "Search festival donors": "উৎসবের দাতাদের খুঁজুন",
  "Search by at least 2 characters, then link a shared donor to this festival.": "অন্তত ২টি অক্ষর লিখে খুঁজুন, তারপর যৌথ দাতাকে এই উৎসবের সঙ্গে যুক্ত করুন।",
  "Linking…": "যুক্ত করা হচ্ছে…",
  "Link to this festival": "এই উৎসবের সঙ্গে যুক্ত করুন",
  "No unlinked donors found": "যুক্ত নয় এমন কোনো দাতা পাওয়া যায়নি",
  "Try another name or phone number.": "অন্য নাম বা ফোন নম্বর দিয়ে চেষ্টা করুন।",
  "Search for a shared donor": "যৌথ দাতার প্রোফাইল খুঁজুন",
  "Type at least 2 characters to find an existing donor.": "আগে থেকে থাকা দাতাকে খুঁজতে অন্তত ২টি অক্ষর লিখুন।",
  "Select a festival from the top bar to view its donors.": "দাতাদের দেখতে উপরের বার থেকে একটি উৎসব বেছে নিন।",
  "Vendor contacts linked to the selected festival.": "বাছাই করা উৎসবের সঙ্গে যুক্ত বিক্রেতাদের যোগাযোগের তথ্য।",
  "Link an existing shared vendor": "আগে থেকে থাকা যৌথ বিক্রেতার প্রোফাইল যুক্ত করুন",
  "Show festival vendors": "উৎসবের বিক্রেতাদের দেখান",
  "Type at least 2 characters to find an existing vendor profile.": "আগে থেকে থাকা বিক্রেতাকে খুঁজতে অন্তত ২টি অক্ষর লিখুন।",
  "Searching vendors": "বিক্রেতাদের খোঁজা হচ্ছে",
  "No unlinked vendors found": "যুক্ত নয় এমন কোনো বিক্রেতা পাওয়া যায়নি",
  "No vendors linked to this festival": "এই উৎসবের সঙ্গে কোনো বিক্রেতা যুক্ত নেই",
  "Add a vendor or link an existing profile to this festival.": "একজন বিক্রেতা যোগ করুন অথবা আগে থেকে থাকা প্রোফাইল এই উৎসবের সঙ্গে যুক্ত করুন।",
  "Search by vendor name or locality.": "বিক্রেতার নাম বা এলাকা দিয়ে খুঁজুন।",
  "Select a festival from the top bar to view its vendors.": "বিক্রেতাদের দেখতে উপরের বার থেকে একটি উৎসব বেছে নিন।",
  "Vendor directory": "বিক্রেতাদের তালিকা",
  "Search vendors": "বিক্রেতা খুঁজুন",
  "Record payment": "পেমেন্ট নথিভুক্ত করুন",
  "active vendors": "সক্রিয় বিক্রেতা",
  "No matching vendors": "কোনো বিক্রেতা মেলেনি",
  "Try a different name or locality.": "অন্য নাম বা এলাকা দিয়ে চেষ্টা করুন।",
  "Find donors linked to the selected festival.": "বাছাই করা উৎসবের সঙ্গে যুক্ত দাতাদের খুঁজুন।",
  "Save a shared donor profile and link it to the selected festival.": "একটি যৌথ দাতার প্রোফাইল সংরক্ষণ করে বাছাই করা উৎসবের সঙ্গে যুক্ত করুন।",
  "Choose a festival in the top bar before adding a donor.": "দাতা যোগ করার আগে উপরের বার থেকে একটি উৎসব বেছে নিন।",
  "Donor contact information and this festival’s contribution summary.": "দাতার যোগাযোগের তথ্য এবং এই উৎসবের অবদানের সারাংশ।",
  "This festival only, including pending and rejected entries.": "অপেক্ষমাণ ও প্রত্যাখ্যাত এন্ট্রিসহ শুধুমাত্র এই উৎসবের তথ্য।",
  "Festival approved total": "এই উৎসবের অনুমোদিত মোট",
  "approved payment": "অনুমোদিত পেমেন্ট",
  "approved payments": "অনুমোদিত পেমেন্ট",
  "Contribution history": "অবদানের ইতিহাস",
  "Manage team": "দল পরিচালনা",
  "Close team": "দল বন্ধ করুন",
  "Festival team": "উৎসবের দল",
  "Each assignment applies only to this festival.": "প্রতিটি দায়িত্ব শুধুমাত্র এই উৎসবের জন্য প্রযোজ্য।",
  "Loading team": "দলের তথ্য লোড হচ্ছে",
  "No one is assigned to this festival yet.": "এই উৎসবে এখনও কাউকে দায়িত্ব দেওয়া হয়নি।",
  "Search existing accounts": "আগে থেকে থাকা অ্যাকাউন্ট খুঁজুন",
  "Search by name or mobile number": "নাম বা মোবাইল নম্বর দিয়ে খুঁজুন",
  "Select an existing account if the person is already registered.": "ব্যক্তিটি আগে থেকে নিবন্ধিত থাকলে তাঁর অ্যাকাউন্ট বেছে নিন।",
  "Searching accounts": "অ্যাকাউন্ট খোঁজা হচ্ছে",
  "Festival role": "উৎসবের দায়িত্ব",
  "Festival Member": "উৎসবের সদস্য",
  "Festival Committee": "উৎসবের কমিটি",
  "Festival Cashier": "উৎসবের ক্যাশিয়ার",
  "Assigning…": "দায়িত্ব দেওয়া হচ্ছে…",
  "Assign existing account": "আগে থেকে থাকা অ্যাকাউন্টে দায়িত্ব দিন",
  "Create new app account": "নতুন অ্যাপ অ্যাকাউন্ট তৈরি করুন",
  "Create and assign": "তৈরি করে দায়িত্ব দিন",
  "This account can access only its assigned festival. The person must change the temporary password on first sign-in.": "এই অ্যাকাউন্টটি শুধুমাত্র নির্ধারিত উৎসবে প্রবেশ করতে পারবে। প্রথমবার সাইন ইন করার সময় অস্থায়ী পাসওয়ার্ড বদলাতে হবে।",
  "Temporary password": "অস্থায়ী পাসওয়ার্ড",
  "Address": "ঠিকানা",
  "Creating account…": "অ্যাকাউন্ট তৈরি হচ্ছে…",
  "Remove": "সরান",
  "Sign out": "সাইন আউট",
  "Club-wide role": "ক্লাবব্যাপী ভূমিকা",
  "Update role": "ভূমিকা আপডেট করুন",
  "Festival-specific roles stay unchanged.": "উৎসবভিত্তিক ভূমিকা অপরিবর্তিত থাকবে।",
  "Club role changes apply across the club; festival roles are managed separately.": "ক্লাবের ভূমিকা পুরো ক্লাবে প্রযোজ্য; উৎসবের ভূমিকা আলাদাভাবে পরিচালিত হয়।",
  "updated to": "এখন",
  "No assigned role": "কোনো ভূমিকা নির্ধারিত নেই",
  "Could not change this user's role.": "এই ব্যবহারকারীর ভূমিকা বদলানো যায়নি।",
};

export function translateText(text: string, language: AppLanguage): string {
  if (language === "en-IN") return text;
  const clean = text.replace(/\s+/g, " ").trim();
  const translation = bengali[clean] ?? catalogBengali[clean] ?? extraBengali[clean] ?? authBengali[clean] ?? googleBengali[clean] ?? accountBengali[clean] ?? adminBengali[clean] ?? festivalBengali[clean] ?? workspaceDesignBengali[clean] ?? reportBengali[clean];
  if (translation) return translation;
  const greeting = clean.match(/^Namaskar, (.+)$/);
  if (greeting) return `নমস্কার, ${greeting[1]}`;
  const page = clean.match(/^Page (\d+) of (\d+)$/);
  if (page) return `পৃষ্ঠা ${page[1]} / ${page[2]}`;
  const showing = clean.match(/^Showing ([\d,]+)–([\d,]+) of ([\d,]+)$/);
  if (showing) return `মোট ${showing[3]}টির মধ্যে ${showing[1]}–${showing[2]} দেখানো হচ্ছে`;
  const activeDonors = clean.match(/^(\d+) active donors · page (\d+) of (\d+)$/);
  if (activeDonors) return `${activeDonors[1]} জন সক্রিয় দাতা · পৃষ্ঠা ${activeDonors[2]} / ${activeDonors[3]}`;
  const roleChange = clean.match(/^Change (.+) from (.+) to (.+)\? Festival-specific roles stay unchanged\.$/);
  if (roleChange) return `${roleChange[1]}-এর ক্লাবব্যাপী ভূমিকা ${roleChange[2]} থেকে ${roleChange[3]} করতে চান? উৎসবভিত্তিক ভূমিকা অপরিবর্তিত থাকবে।`;
  const donorCount = clean.match(/^(\d+) active (?:donor|donors) · showing (\d+)–(\d+)$/);
  if (donorCount) return `${donorCount[1]} জন সক্রিয় দাতা · ${donorCount[2]}–${donorCount[3]} জন দেখানো হচ্ছে`;
  const by = clean.match(/^Collected by (.+)$/);
  if (by) return `সংগ্রহ করেছেন ${by[1]}`;
  const overpaid = clean.match(/^Overpaid by (.+)\. You can still record this installment\.$/);
  if (overpaid) return `অতিরিক্ত দেওয়া হয়েছে ${overpaid[1]}। তবুও এই কিস্তিটি নথিভুক্ত করা যাবে।`;
  return text;
}

type LanguageContextValue = { language: AppLanguage; setLanguage: (value: AppLanguage) => void; t: (text: string) => string; locale: string };
const LanguageContext = createContext<LanguageContextValue>({ language: "bn-IN", setLanguage: () => {}, t: (text) => text, locale: "bn-IN" });

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>("bn-IN");
  useEffect(() => {
    const saved = window.localStorage.getItem("club-fund-language");
    const selected: AppLanguage = saved === "en-IN" ? "en-IN" : "bn-IN";
    setLanguageState(selected);
    document.documentElement.lang = selected;
  }, []);
  const setLanguage = useCallback((selected: AppLanguage) => {
    setLanguageState(selected);
    window.localStorage.setItem("club-fund-language", selected);
    document.documentElement.lang = selected;
  }, []);
  const t = useCallback((text: string) => translateText(text, language), [language]);
  return <LanguageContext.Provider value={{ language, setLanguage, t, locale: language }}>{children}</LanguageContext.Provider>;
}

export function useLanguage() { return useContext(LanguageContext); }

export function translateFeatureScreen<T extends { title: string; group: string; description: string; empty?: string; columns?: string[]; fields?: Array<{ label: string; placeholder?: string; hint?: string; options?: string[] }>; info?: string; targetLabel?: string }>(screen: T, t: (text: string) => string): T {
  return { ...screen, title: t(screen.title), group: t(screen.group), description: t(screen.description), empty: screen.empty ? t(screen.empty) : undefined, columns: screen.columns?.map(t), info: screen.info ? t(screen.info) : undefined, targetLabel: screen.targetLabel ? t(screen.targetLabel) : undefined, fields: screen.fields?.map((field) => ({ ...field, label: t(field.label), placeholder: field.placeholder ? t(field.placeholder) : undefined, hint: field.hint ? t(field.hint) : undefined, options: field.options?.map(t) })) };
}
