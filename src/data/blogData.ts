import { SAFETY_BLOG_POSTS } from './safetyBlogData';

export interface BlogSection {
  heading: string;
  paragraphs: string[];
  keyPoints?: string[];
}

export interface BlogPost {
  sources?: { label: string; url: string }[];
  slug: string;
  title: string;
  h1: string;
  category: string;
  readTime: string;
  publishedDate: string;
  metaDescription: string;
  summary: string;
  sections: BlogSection[];
  keyTakeaway: string;
}

const CORE_BLOG_POSTS: BlogPost[] = [
  {
    slug: 'industrial-pressure-gauge-buying-checklist',
    title: 'Industrial Pressure Gauge Buying Checklist: 7 Things to Confirm',
    h1: '7 Things to Check Before Buying an Industrial Pressure Gauge',
    category: 'Buying Guides',
    readTime: '6 min read',
    publishedDate: '2026-12-20',
    metaDescription: 'Use this practical industrial pressure gauge buying checklist to confirm pressure range, dial size, wetted materials, process connection, mounting and operating conditions before ordering.',
    summary: 'A pressure gauge should match the process, not just the pipe connection. Confirm these seven details before requesting a quotation or placing an order.',
    sections: [
      {
        heading: '1. Confirm the normal operating pressure and the required range',
        paragraphs: [
          'Start with the normal working pressure, the highest pressure the line can experience, and whether pressure is steady, pulsating or subject to sudden surges. The selected full-scale range should leave the pointer operating in a readable part of the scale while allowing for credible process variations.',
          'Do not select a range from the normal pressure alone. Pump starts, compressor cycling, water hammer and other transient conditions can expose an instrument to pressures well above its normal reading. Check the applicable instrument standard and the gauge manufacturer’s recommendations for the actual duty.'
        ],
        keyPoints: [
          'Record normal, maximum and transient pressure conditions.',
          'Confirm the unit and scale required: bar, psi, kPa or another unit.',
          'Consider a pressure snubber, pulsation dampener or other protection where the process requires it.'
        ]
      },
      {
        heading: '2. Choose a dial size that can be read safely',
        paragraphs: [
          'Dial diameter affects readability and available scale spacing. A compact dial may suit a machine with close access, while a larger dial is easier to read from a normal inspection walkway or from a distance.',
          'Consider the real viewing position, lighting, vibration and whether operators need to read the instrument while wearing protective equipment. A larger dial does not improve the measurement itself, but it can make routine monitoring easier.'
        ]
      },
      {
        heading: '3. Check the wetted parts against the process medium',
        paragraphs: [
          'The socket and sensing element are exposed to the process medium. Their material must be compatible with the fluid, its concentration, temperature and operating conditions. Brass or copper-alloy wetted parts can be suitable for many non-corrosive services; stainless-steel wetted parts are often selected for more demanding industrial environments.',
          'Do not assume that an all-stainless appearance means every internal part is the same grade. Ask the supplier to identify the material of the wetted parts separately from the case. For aggressive, viscous, crystallising or hygienic media, a diaphragm seal or another process-isolation arrangement may be more appropriate.'
        ],
        keyPoints: [
          'Identify the process fluid and any cleaning chemicals.',
          'Specify the required grade for the socket and sensing element.',
          'Evaluate a diaphragm seal for media that may clog, crystallise or attack the sensing element.'
        ]
      },
      {
        heading: '4. Match the process connection and thread',
        paragraphs: [
          'Confirm the connection size, thread form and gender before ordering. NPT and BSP/G threads are not interchangeable simply because their nominal sizes look similar. An incorrect thread can cause leakage, damage the fitting or require an unsafe workaround.',
          'Check the connection orientation as well: common configurations include bottom entry and back entry. Where an existing installation is being replaced, compare the new instrument with the installed connection and available clearance.'
        ]
      },
      {
        heading: '5. Select the correct mounting arrangement',
        paragraphs: [
          'Decide whether the gauge will be mounted directly on a pipeline, on a panel, on a bracket or through a remote connection. Panel cut-outs, centre-back connections, lower-back connections and bottom connections serve different installation needs.',
          'Also check whether the operator can see the dial without reaching across hot, moving or pressurised equipment. Good instrument placement supports safer inspection and maintenance.'
        ]
      },
      {
        heading: '6. Account for vibration, temperature and the environment',
        paragraphs: [
          'Mechanical vibration and pressure pulsation can make a pointer difficult to read and may accelerate wear. A liquid-filled gauge can damp pointer movement in suitable applications, while a snubber or pulsation dampener can help address pressure fluctuations. These measures solve different problems and should be selected for the actual installation.',
          'Review ambient temperature, process temperature, moisture, washdown, dust and outdoor exposure. Confirm the gauge’s temperature limits, case protection and filling-fluid suitability with the manufacturer.'
        ]
      },
      {
        heading: '7. Confirm accuracy, documentation and quantity',
        paragraphs: [
          'State the accuracy class or tolerance required by the application and any inspection, calibration or documentation requirements. Critical process, quality or safety duties may need traceable calibration documentation under the site’s quality system.',
          'Before requesting a quotation, put the specifications together in one line: range and unit, dial size, wetted material, connection and thread, mounting, filling, accuracy requirement and quantity. This helps the supplier quote the correct configuration rather than making assumptions.'
        ],
        keyPoints: [
          'Share the complete specification and installation details.',
          'Confirm certificates or test reports only when required for the job.',
          'Check that the supplied configuration matches the approved datasheet.'
        ]
      }
    ],
    keyTakeaway: 'A correct pressure gauge selection starts with process conditions and material compatibility. Confirm the range, readability, wetted parts, thread, mounting and environment before comparing prices.'
  },
  {
    slug: 'when-to-use-glycerin-filled-pressure-gauge',
    title: 'When to Use a Glycerin-Filled Pressure Gauge',
    h1: 'When Should You Use a Glycerin-Filled Pressure Gauge?',
    category: 'Applications',
    readTime: '5 min read',
    publishedDate: '2026-12-20',
    metaDescription: 'Learn how glycerin-filled pressure gauges help in vibrating and pulsating applications, what they do not protect against, and which temperature and compatibility checks matter.',
    summary: 'Liquid filling can make a pressure gauge easier to read in a vibrating installation. It is useful in the right conditions, but it is not a substitute for correct range selection or process protection.',
    sections: [
      {
        heading: 'What does the liquid filling do?',
        paragraphs: [
          'A glycerin-filled pressure gauge contains liquid inside the case around the pointer mechanism. The liquid adds damping, reducing rapid pointer oscillation caused by mechanical vibration or pulsating pressure. A steadier pointer can make readings easier for an operator to interpret.',
          'The filling can also help cushion moving parts against continuous vibration. The benefit depends on the instrument design, the process and the surrounding environment; it should not be treated as a universal upgrade for every pressure measurement.'
        ]
      },
      {
        heading: 'Applications where a filled gauge may help',
        paragraphs: [
          'Filled gauges are commonly considered on pumps, compressors, hydraulic equipment and other machinery where vibration or pulsation makes a dry-gauge pointer difficult to read. They may also be useful where frequent pointer movement makes routine monitoring harder.',
          'Before choosing one, determine whether the main issue is vibration transmitted through the mounting, pressure pulsation in the line or a short-duration pressure surge. A filled case damps pointer movement, while a snubber, pulsation dampener or correctly selected pressure range may be needed to address process-side fluctuations.'
        ],
        keyPoints: [
          'Useful when vibration causes an unstable pointer.',
          'Can improve readability on suitable pump and compressor installations.',
          'Should be selected together with the correct range and connection.'
        ]
      },
      {
        heading: 'Check temperature and filling-fluid compatibility',
        paragraphs: [
          'The filling fluid has an operating temperature range and can change viscosity as temperature changes. Very low or high ambient temperatures may affect pointer response or make a different filling fluid or instrument arrangement necessary. Always verify the manufacturer’s stated ambient and process-temperature limits.',
          'Check seal and window materials, case construction and the installation environment as well. If the gauge is installed outdoors, exposed to washdown or used near a hot process, the full instrument specification matters—not just the word “glycerin-filled”.'
        ]
      },
      {
        heading: 'What a glycerin-filled gauge does not do',
        paragraphs: [
          'Liquid filling does not increase the gauge’s pressure rating, make an incompatible wetted material safe for a chemical, or isolate the sensing element from the process. It also does not automatically prevent damage from severe overpressure or water hammer.',
          'If the process medium is corrosive, viscous, crystallising or likely to block a small passage, evaluate wetted-material compatibility and whether a diaphragm seal is required. If the line has severe pulsation or surge, ask an instrumentation specialist to assess suitable pressure protection.'
        ],
        keyPoints: [
          'It is not a substitute for correct pressure-range selection.',
          'It does not change process-wetted material compatibility.',
          'It does not replace a snubber, dampener or diaphragm seal where one is required.'
        ]
      },
      {
        heading: 'Information to share when requesting a filled gauge',
        paragraphs: [
          'Provide the normal and maximum pressure, whether the pressure is steady or pulsating, the source of vibration, ambient and process temperatures, process medium, dial size, connection and mounting position. Also mention any outdoor or washdown exposure.',
          'With these details, a supplier can check whether a glycerin-filled gauge is suitable or whether a different instrument configuration would be more appropriate.'
        ]
      }
    ],
    keyTakeaway: 'Choose a glycerin-filled gauge when damping will improve readability in a suitable environment. Confirm temperature limits and process compatibility, and use separate pressure protection when the application needs it.'
  },
  {
    slug: 'ss304-vs-ss316-pressure-gauge-wetted-parts',
    title: 'SS304 vs SS316 Pressure Gauge Wetted Parts: What to Specify',
    h1: 'SS304 vs SS316: Choosing Pressure Gauge Wetted Parts',
    category: 'Materials & Selection',
    readTime: '5 min read',
    publishedDate: '2026-12-20',
    metaDescription: 'Understand the practical difference between SS304 and SS316 pressure gauge materials, including wetted parts, chloride exposure and why process compatibility must be checked.',
    summary: 'The stainless-steel grade matters most where the process medium contacts the instrument. Learn what to specify and why the case grade and wetted-parts grade should be checked separately.',
    sections: [
      {
        heading: 'The main difference between 304 and 316 stainless steel',
        paragraphs: [
          'Both 304 and 316 are widely used austenitic stainless-steel grades. Grade 316 contains molybdenum, which generally improves resistance to pitting and crevice corrosion in chloride-containing environments compared with 304.',
          'That difference can matter in process plants, coastal locations, cooling-water systems and services involving chloride exposure. However, neither grade is corrosion-proof in every chemical. Concentration, temperature, flow, contamination and cleaning conditions can change material performance.'
        ]
      },
      {
        heading: 'Do not confuse the case with the wetted parts',
        paragraphs: [
          'The case is the outer housing that protects the dial and mechanism from the surrounding environment. Wetted parts are the components exposed to the process medium, typically including the pressure connection and sensing element. A gauge may have a stainless-steel case while using a different material for its wetted parts.',
          'For process compatibility, specify the required grade of the socket and sensing element—not simply “stainless steel gauge”. Ask for the material details on the datasheet or quotation so the supplied configuration can be checked against the process.'
        ],
        keyPoints: [
          'Case material protects the instrument externally.',
          'Wetted-parts material must be suitable for the process medium.',
          'Confirm the stated grade for each process-contact component.'
        ]
      },
      {
        heading: 'When might 304 be suitable?',
        paragraphs: [
          'SS304 is widely used for instrument housings and for process duties where its corrosion resistance is suitable. It may be an economical choice for many general industrial environments and non-aggressive services.',
          'Do not select it solely because the process is described as “water” or “air”. Water chemistry, chlorides, additives, temperature and cleaning chemicals can affect compatibility. Review the actual service conditions before approving the material.'
        ]
      },
      {
        heading: 'When might 316 be preferred?',
        paragraphs: [
          'SS316 or an appropriate 316L component is often considered where additional resistance to pitting and crevice corrosion is needed, particularly in chloride-bearing environments. It is a common option for more demanding process applications, subject to a proper compatibility review.',
          'A 316 designation alone is not a complete engineering approval. Some chemicals and operating conditions can attack 316 as well. For concentrated chemicals, mixed media, high temperatures or critical service, consult a material compatibility reference or corrosion specialist.'
        ]
      },
      {
        heading: 'A practical material specification checklist',
        paragraphs: [
          'When ordering, provide the exact process fluid, concentration where known, operating and cleaning temperatures, pressure range, and whether the service includes chlorides or other corrosive constituents. Identify whether you are specifying the case, socket, sensing element or every wetted component.',
          'If the medium can clog, crystallise, become viscous or attack the sensing element, also evaluate a diaphragm seal or another process-isolation solution. The correct choice should be recorded on the instrument datasheet and checked when the goods arrive.'
        ],
        keyPoints: [
          'Describe the process medium and operating conditions.',
          'State case and wetted-parts grades separately.',
          'Verify compatibility for the actual concentration and temperature.',
          'Consider a diaphragm seal where direct exposure is unsuitable.'
        ]
      }
    ],
    keyTakeaway: 'SS316 generally offers better pitting and crevice-corrosion resistance than SS304 in chloride exposure, but material selection must be based on the actual process. Always specify wetted parts separately from the case.'
  }
];

export const BLOG_POSTS: BlogPost[] = [...CORE_BLOG_POSTS, ...SAFETY_BLOG_POSTS];
