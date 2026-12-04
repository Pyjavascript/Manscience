// Roadmap rating questions, from the questionnaire sheet (Core, ND Module,
// NT Module). Every question has an adult wording and, where the sheet has
// one, a child wording that a parent answers. Each user gets the core
// questions first, then one module (see buildRoadmapDataset in helpers.js).
// `type` is sent to the roadmap backend as each domain's domain_type.

export const CORE_DOMAINS = [
  {
    domain: "Attention & focus",
    type: "Spine",
    questions: [
      {
        id: "C01",
        adult: "I find it hard to concentrate or stay focused on a task",
        child: "Finds it hard to stay focused on a task or activity",
      },
      {
        id: "C02",
        adult: "I am easily distracted and lose my place in what I'm doing",
        child: "Is easily distracted and loses track of what they were doing",
      },
      {
        id: "C04",
        adult: "I start tasks but struggle to finish them",
        child: "Starts tasks but struggles to finish them",
      },
    ],
  },
  {
    domain: "Memory & processing",
    type: "Spine",
    questions: [
      {
        id: "C05",
        adult: "I forget recent events, names or where I put things",
        child: "Forgets recent events, names or where they put things",
      },
      {
        id: "C06",
        adult: "I struggle to hold information in mind (instructions, numbers)",
        child: "Struggles to hold information in mind (instructions, mental maths)",
      },
      {
        id: "C07",
        adult: "I take longer to process or understand information",
        child: "Takes longer than others their age to process or understand information",
      },
    ],
  },
  {
    domain: "Executive function",
    type: "Spine",
    questions: [
      {
        id: "C09",
        adult: "I find it hard to plan, organise or prioritise tasks",
        child: "Finds it hard to plan or organise tasks (homework, getting ready)",
      },
      {
        id: "C10",
        adult: "I struggle to start tasks even when I want to",
        child: "Struggles to get started on tasks, even ones they want to do",
      },
      {
        id: "C11",
        adult: "I have trouble switching between tasks or coping with changes to plans",
        child: "Has trouble switching between activities or coping with changes to routine",
      },
    ],
  },
  {
    domain: "Motor & coordination",
    type: "Spine",
    questions: [
      {
        id: "C13",
        adult: "Fine-motor tasks (writing, buttons, utensils) are difficult for me",
        child: "Finds fine-motor tasks hard (buttons, laces, cutlery, scissors)",
      },
      {
        id: "C14",
        adult: "My balance or steadiness is affected",
        child: "Has poor balance (standing still or moving on uneven ground)",
      },
      {
        id: "C15",
        adult: "My coordination or walking feels clumsy or has changed",
        child: "Is clumsy — bumps into things, trips or drops items often",
      },
    ],
  },
  {
    domain: "Mood & emotional regulation",
    type: "Complementary",
    questions: [
      {
        id: "C17",
        adult: "I feel low, sad or down most of the day",
        child: "Seems low, sad or down much of the time",
      },
      {
        id: "C19",
        adult: "I feel hopeless or that things won't improve",
        child: 'Says things like "nothing will get better" or "I\'m no good"',
      },
      {
        id: "C20",
        adult: "My emotional reactions are big and hard to calm",
        child: "Has big emotional reactions (meltdowns) that are hard to calm",
      },
    ],
  },
  {
    domain: "Anxiety & stress",
    type: "Complementary",
    questions: [
      {
        id: "C22",
        adult: "I feel anxious, worried or on edge",
        child: "Seems anxious, worried or fearful",
      },
      {
        id: "C24",
        adult: "I worry excessively about everyday things",
        child: "Worries a lot about everyday things or new situations",
      },
      {
        id: "C25",
        adult: "I feel physical stress symptoms (racing heart, tension, breathlessness)",
        child: "Complains of stomach aches, headaches or tension when stressed",
      },
    ],
  },
  {
    domain: "Sleep",
    type: "Complementary",
    questions: [
      {
        id: "C26",
        adult: "I have trouble falling asleep",
        child: "Has trouble falling asleep",
      },
      {
        id: "C27",
        adult: "I wake often or can't stay asleep",
        child: "Wakes often in the night",
      },
      {
        id: "C29",
        adult: "Poor sleep affects my daytime functioning",
        child: "Is tired or irritable in the day because of poor sleep",
      },
    ],
  },
  {
    domain: "Energy & daily function",
    type: "Complementary",
    questions: [
      {
        id: "C30",
        adult: "I feel persistently fatigued or low on energy",
        child: "Has low energy or stamina",
      },
      {
        id: "C32",
        adult: "Daily tasks (work, chores, self-care) feel hard to manage",
        child: "Finds age-appropriate self-care hard (dressing, teeth, toileting)",
      },
      {
        id: "C33",
        adult: "I feel restless or unable to settle",
        child: "Is constantly restless or unable to settle",
      },
    ],
  },
];

export const ND_DOMAINS = [
  {
    domain: "Sensory processing",
    type: "Spine",
    questions: [
      {
        id: "N01",
        adult: "Everyday sounds, bright lights or busy places overwhelm me",
        child: "Covers ears or gets overwhelmed by everyday sounds, lights or crowds",
      },
      {
        id: "N03",
        adult: "I seek intense sensations (movement, deep pressure, touching things)",
        child: "Seeks intense input — spinning, crashing, deep pressure, touching everything",
      },
      {
        id: "N04",
        adult: "I don't notice pain, heat, cold or pressure the way others do",
        child: "Is under-responsive to pain, heat, cold or pressure",
      },
    ],
  },
  {
    domain: "Auditory & language",
    type: "Spine",
    questions: [
      {
        id: "N05",
        adult: "I need instructions repeated, especially in noisy places",
        child: "Needs instructions repeated or seems not to hear in noisy settings",
      },
      {
        id: "N07",
        adult: "People say my voice is too loud, too quiet or flat",
        child: "Speaks too loudly or quietly, or with flat, off-rhythm expression",
      },
      {
        id: "N08",
        adult: "I find it hard to put my thoughts into smooth sentences",
        child: "Speech is not yet smooth; has difficulty starting or sequencing sentences",
      },
    ],
  },
  {
    domain: "Academic & learning",
    type: "Spine",
    questions: [
      {
        id: "N09",
        adult: "Reading is slow or effortful for me",
        child: "Has trouble learning to read (slow, effortful, below age level)",
      },
      {
        id: "N11",
        adult: "I struggle with numbers, calculations or budgets",
        child: "Struggles with numbers, counting or basic maths",
      },
      {
        id: "N12",
        adult: "Writing or handwriting is slow, messy or tiring for me",
        child: "Writing, copying from the board or handwriting is slow, messy or tiring",
      },
    ],
  },
  {
    domain: "Body awareness",
    type: "Spine",
    questions: [
      {
        id: "N13",
        adult: "I don't notice hunger, thirst, temperature or toilet needs until late",
        child: "Doesn't sense hunger, thirst, temperature or toilet needs",
      },
      {
        id: "N14",
        adult: "I can't judge my body's position without looking",
        child: "Can't judge body position without looking",
      },
      {
        id: "N15",
        adult: "Crossing the midline is hard for me (e.g. jumping jacks, drawing an X)",
        child: "Has difficulty crossing the midline (right hand to left knee, jumping jacks, drawing an X)",
      },
    ],
  },
  {
    domain: "Behaviour",
    type: "Complementary",
    questions: [
      {
        id: "N17",
        adult: "I make repetitive movements or sounds (rocking, tapping, tics)",
        child: "Makes repetitive movements or sounds (flapping, rocking, tics, throat-clearing)",
      },
      {
        id: "N18",
        adult: "I need sameness and react strongly when routines change",
        child: "Has a strong need for sameness; reacts intensely when routines change",
      },
      {
        id: "N19",
        adult: "I act without thinking, interrupt or struggle to wait",
        child: "Is impulsive — acts without thinking, interrupts, struggles to wait",
      },
    ],
  },
  {
    domain: "Social",
    type: "Complementary",
    questions: [
      {
        id: "N21",
        adult: "I find it hard to make or keep friends",
        child: "Has difficulty making or keeping friends with same-age peers",
      },
      {
        id: "N22",
        adult: "I use limited eye contact, facial expression or gesture",
        child: "Uses limited eye contact, facial expression or gesture",
      },
      {
        id: "N23",
        adult: "I struggle to read others' feelings, tone or social cues",
        child: "Struggles to read others' feelings, tone or social cues",
      },
    ],
  },
  {
    domain: "Gut health",
    type: "Complementary",
    questions: [
      {
        id: "N25",
        adult: "I have constipation, diarrhoea or irregular bowel movements",
        child: "Has constipation, diarrhoea or irregular bowel movements",
      },
      {
        id: "N26",
        adult: "I have bloating, wind or tummy pain",
        child: "Has bloating, wind or tummy pain",
      },
      {
        id: "N28",
        adult: "I eat a very limited range of foods",
        child: "Eats a very restricted or selective range of foods",
      },
    ],
  },
];

// Adults only: the sheet has no child wording for this module
export const NT_DOMAINS = [
  {
    domain: "Trauma",
    type: "Complementary",
    questions: [
      { id: "T01", adult: "I have unwanted, intrusive memories of a distressing event" },
      { id: "T02", adult: "I have flashbacks or nightmares about it" },
      { id: "T04", adult: "I avoid reminders of what happened" },
    ],
  },
  {
    domain: "Pain",
    type: "Complementary",
    questions: [
      { id: "T06", adult: "I experience ongoing or recurring physical pain" },
      { id: "T07", adult: "Pain interferes with my daily activities" },
      { id: "T08", adult: "Pain disturbs my sleep or concentration" },
    ],
  },
  {
    domain: "Stress load",
    type: "Complementary",
    questions: [
      { id: "T11", adult: "Stress feels overwhelming or hard to manage" },
      {
        id: "T12",
        adult: "I have more demands on me than I can handle (work, caregiving, money)",
      },
      { id: "T13", adult: "I feel burnt out or emotionally exhausted" },
    ],
  },
];
