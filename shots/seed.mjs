// The state before the split, with made-up names: an edited-over invitation.
import fs from 'fs';
const cfg={groomName:"سامر عمر الحلبي",groomShort:"سامر",brideDisplay:"ليان الهادي",groomFatherTitle:"الحاج",groomFather:"عمر الحلبي",groomFatherDeceased:false,brideFatherTitle:"الحاج",brideFather:"نبيل الشامي",brideFatherDeceased:false,deceasedLabel:"رحمه الله",
opening:"بكل حُبٍ وودّ ..",invitationLine:"نتشرف بدعوتكم لحضور حفل خطوبة {groom} نجل {groomFather} على {bride} كريمة {brideFather}",personalLine:"حضوركم يُتمّ فرحتنا، ويزيد ليلتنا بهجةً وجمالاً",notesTitle:"ملاحظة",closing:"دمتم ودامت أفراحكم عامرة بالمحبة",families:"آل الحلبي · آل الشامي",
shareMessage:"{name}، يسعدنا ويشرّفنا حضوركم حفل زفاف سامر 🤍\nدعوتكم الخاصة هنا:\n{link}",rules:[{icon:"heart",title:"يرجى تأكيد الحضور",text:"يرجى تأكيد الحضور أو الاعتذار قبل الحفل بثلاثة أيام"}],
events:{men:{title:"",venue:"",address:"",mapUrl:"",mapCoords:"",note:""},women:{title:"حفل النساء",venue:"صالة الياسمين",address:"ريف دمشق",mapUrl:"https://www.google.com/maps?q=33.513800,36.276500",mapCoords:"33.513800,36.276500",note:""}},
startsAt:"2027-01-13T17:00",utcOffset:"+03:00",rsvpOpen:true,theme:"blush",font:"classic",metal:"theme",status:"auto",endedTitle:"تمّ الزواج",endedText:"شكراً لكل من شاركنا الفرح",galleryEnabled:true,galleryTitle:"من ليلة الفرح",inviteGalleryTitle:"من أجمل لحظاتنا",splashTitle:"تمّت دعوتك",splashText:"بكل الحب، يسعدنا أن تشاركنا فرحتنا",verseEnabled:true,verseText:"وَالْمُوفُونَ بِعَهْدِهِمْ إِذَا عَاهَدُوا",verseRef:"سورة البقرة · ١٧٧",blessingEnabled:true,blessingText:"بارك الله لهما وبارك عليهما وجمع بينهما في خير",generalTitle:"دعوة خاصة",generalLine:"لحضور حفل خطوبة",contractEnabled:false,contractCaption:"على سُنّة الله ورسوله",coupleArtEnabled:true,contactEnabled:true,contactTitle:"للتواصل",contactText:"لأي سؤال أو مساعدة في الوصول، يسعدنا تواصلكم",contacts:[{name:"سامر",phone:"+963900000000"}]};
fs.writeFileSync(process.argv[2],`UPDATE invite_settings SET value='${JSON.stringify(cfg)}', updated_at='2026-12-30T10:00:00.000Z' WHERE key='config';
INSERT INTO invite_guests (slug,name,honorific,parties,created_at) VALUES ('haifa-k7m2qx9wbe','هيفاء','الآنسة','women','2026-12-30T10:00:00.000Z'),('old-abcdefghjk','ضيف العرس','السيد','both','2026-10-20T10:00:00.000Z');
INSERT INTO invite_rsvps (guest_id,name,attending,men,women,created_at) VALUES (1,'الآنسة هيفاء',1,0,1,'2026-12-30T12:00:00.000Z');
INSERT INTO invite_settings (key,value,updated_at) VALUES ('song','{"version":"1","type":"audio/wav","name":"song.wav","size":160044}','2026-12-30T10:00:00.000Z');
`);
fs.writeFileSync("/tmp/after.sql",`INSERT INTO invite_guests (slug,name,honorific,parties,invite,note,theme) VALUES
('nour','نور "الهدى" & <أهلها>','الآنسة','women','sero','','navy'),
('omar','عمر','السيد','both','sero','أهلاً {اسم المدعو}. ننتظرك يا غالي','');
UPDATE invite_guests SET theme=NULL WHERE theme='';
UPDATE invite_guests SET invite='sero' WHERE slug='haifa-k7m2qx9wbe';`);
