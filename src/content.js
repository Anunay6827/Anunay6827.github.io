/*
  EVERYTHING THE SITE SAYS ABOUT YOU LIVES HERE.
  Both versions (the AK building and the Persona one) read this file, so you
  only write each thing once.
*/

export const profile = {
  initials: 'AK',
  name: 'Anunay', // the greeting
  fullName: 'Anunay Korupolu', // the browser tab, link preview and text page
  role: 'I build AI software, from the model to the screen.',
  about: [
    'I’m an AI software engineer at Navatej Technologies. I build the whole product, from model to interface.',
    'So far I’ve measured utility poles from drone photos, made land-use maps interactive, and caught false alarms in engine tests.',
  ],
  facts: [
    // three label/value pairs fit best
    ['Now', 'AI Software Engineer, Navatej Technologies'],
    ['Studied', 'B.Tech in Artificial Intelligence'],
    ['Focus', 'Computer vision and LLM apps'],
  ],
  funFacts: [
    // shown in the Persona version
    'I’m a novice guitarist.',
    'I’m learning quantum computing at the moment.',
    'I play video games, as you may have guessed.',
  ],
  resume: '/resume.pdf', // in the public folder; set to null to hide the button
}

// four groups fit best
export const skills = [
  { group: 'Languages', items: ['Python', 'TypeScript', 'JavaScript', 'SQL'] },
  { group: 'Full stack', items: ['React', 'FastAPI', 'Flutter', 'Node.js', 'PostgreSQL', 'Supabase', 'Leaflet'] },
  { group: 'Infrastructure', items: ['AWS S3', 'Cognito', 'Celery', 'Redis', 'Docker'] },
  { group: 'AI and data', items: ['PyTorch', 'scikit-learn', 'OpenCV', 'OCR', 'RAG', 'pgvector', 'llama.cpp'] },
]

// newest first, three fit best
export const experience = [
  { role: 'AI Software Engineer', place: 'Navatej Technologies', when: 'May 2026 to now', what: 'Built HeightIQ, which measures what is attached to utility poles from photos and exports engineering models.' },
  { role: 'AI Engineer Intern', place: 'Mahindra.AI', when: 'Apr to May 2026', what: 'Built a model that tells real engine defects from false alarms using sensor data.' },
  { role: 'AI Engineer Intern', place: 'Navatej Technologies', when: 'Jul 2025 to Mar 2026', what: 'Built the vision and OCR pipeline behind FLUM, which turned 200+ land-use maps into editable overlays.' },
]

export const education = [
  { title: 'B.Tech in Artificial Intelligence', place: 'Mahindra University', when: '2022 to 2026', status: 'Complete' },
]

export const certificates = [
  { title: 'AI Master’s Program', by: 'IBM' },
  { title: 'Generative AI', by: 'Google' },
  { title: 'Quantum Computing', by: 'WISER' },
]

const GITHUB = 'https://github.com/Anunay6827'

// three to six; `tab` is the short name for small screens, `link` and `code` are optional, `demo` names one in src/ak/demos.jsx
export const projects = [
  { name: 'Personal Assistant', tab: 'Assistant', year: '2026', stack: ['React', 'FastAPI', 'SQLite', 'llama.cpp'], demo: 'journal', code: `${GITHUB}/Personal-Assistant`,
    what: 'A private chat and journal. A model on your own computer turns the day’s chat into a journal page and tracks mood and energy.' },
  { name: 'MU Connect', year: '2025', stack: ['Flutter', 'Supabase', 'PostgreSQL'], demo: 'campus', code: `${GITHUB}/MU-Connect`,
    what: 'A campus app for Mahindra University, with sign-up by university email, a media feed, and live direct and group chat.' },
  { name: 'CMDCraft', year: '2025', stack: ['PySide6', 'Express', 'Gemini'], demo: 'command', code: `${GITHUB}/unihack-pre-hack`,
    what: 'Fixes Windows problems from plain requests, and checks every command for danger first. 2nd place, Synchrony UniHack 2025.' },
  { name: 'Interview System', tab: 'Interview', year: '2024', stack: ['Python', 'NLP', 'Computer vision'], demo: 'interview', code: `${GITHUB}/Automated-Interview-System`,
    what: 'Listens to spoken answers, scores them, and picks the next question to match. A video mode adds face detection and eye tracking.' },
  { name: 'Blockchain Recommender', tab: 'Blockchain', year: '2025', stack: ['Python', 'Solidity', 'Hardhat'], demo: 'chain', code: `${GITHUB}/Blockchain-Recommender`,
    what: 'A study of three ways to recommend music on a blockchain, tested on 50,000 Last.fm records for precision, recall and hit rate.' },
  { name: 'Image Colorization', tab: 'Colorization', year: '2025', stack: ['PyTorch', 'U-Net', 'VGG-16'], demo: 'colour', code: `${GITHUB}/Image-Colourization`,
    what: 'A neural network that colours black-and-white photos, trained to match how a picture looks rather than each exact pixel.' },
]

/*
  The record player. `tune` names a song built into src/ak/sound.js. To add your
  own, put the file in public/music and write:
  { title: 'Song', color: '#e8441f', src: '/music/song.mp3' }
  A `gain` below 1 turns a loud file down. Only publish music you have the rights to.
*/
export const records = [
  { title: 'Rooftop Laundry', color: '#f8e6dc', tune: 'rooftop' },
  { title: 'Insert Coin', color: '#5fd3a4', tune: 'coin' },
  { title: 'Past Midnight', color: '#6f8bff', tune: 'midnight' },
  { title: 'Made for You', color: '#ffb547', live: true }, // composed on the spot, learns from Keep and Skip
]

export const contact = {
  line: 'Have a project, a role, or a good question? Write to me.',
  email: 'anunay.korupolu@gmail.com', // public
}

// entries without an `href` show as "soon"
export const socials = [
  { id: 'github', label: 'GitHub', handle: 'Anunay6827', href: GITHUB },
  { id: 'linkedin', label: 'LinkedIn', handle: 'anunay-korupolu', href: 'https://www.linkedin.com/in/anunay-korupolu' },
]
