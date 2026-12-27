import type { Page } from './search';
export const infoPages: (Page & { sections: string[][] })[] = [
  {
    path: '/about/',
    name: 'About Sarkari247',
    title: 'About Sarkari247 – Independent Online Tools',
    description:
      'Learn how Sarkari247 combines image, PDF, text and calculator tools, how to check your results and what the service can and cannot do.',
    sections: [
      [
        'An independent tools website',
        'Vijay Raghuwanshi built Sarkari247 to help people prepare files, edit text and calculate dates. It is independently operated and has no affiliation with a government department. We do not take applications, publish official decisions or certify documents.',
      ],
      [
        'Why the tools work together',
        'A form may specify both a photo shape and a file size. You can crop the photo, resize it and compress it in the same workspace. A final check lets you compare the result with the rules you entered.',
      ],
      [
        'How to check a result',
        'Use the current instructions from the organisation receiving your file. Open your download, check readability and keep the original until you are finished. For dates, check whether the last day counts and which cut-off date applies.',
      ],
    ],
  },
  {
    path: '/privacy/',
    name: 'Privacy',
    title: 'Privacy – Files, Browser Storage and Shared Mode',
    description:
      'See how Sarkari247 processes files and text on your device, which preferences stay in your browser and what to clear on a shared computer.',
    sections: [
      [
        'Files and text',
        'The tools process files, pasted text, dates and numbers in the browser. We do not send these inputs to a conversion server or place them in page URLs. Sharing a tool link opens the tool without your inputs.',
      ],
      [
        'Website requests',
        'Cloudflare delivers the site and receives ordinary web request information such as your IP address, requested path and browser information. The site does not load third-party advertising or analytics scripts.',
      ],
      [
        'Preferences and shared computers',
        'This browser can remember your theme, favourite tools and one optional image preset in local storage. Recent tools and results you explicitly keep in Workspace stay in this tab’s memory. A reload, leaving the site, or starting a shared session clears them. Remove individual results from Workspace. Clearing the current tool leaves kept copies available. Offline access saves site code and artwork. The optional document pack includes PDF processing and English and Hindi language data. Neither pack stores your uploads. Remove it under Help on the tool page. Shared mode uses tab storage, hides personal favourites and clears the session after ten minutes of inactivity. Use the session controls when changing users.',
      ],
      [
        'PDF Studio',
        'PDF Studio runs in your browser. It can cache about 41 MB of public editor code for faster startup. Clear site data to remove this cache. It contains no documents or edits. It keeps its preferences in memory for this page only. Closing Studio clears its open files and the link to the last save. Files you downloaded remain on your device. Studio runs separately from the optional offline packs and shared session controls.',
      ],
      [
        'Downloads and clipboard',
        'Closing or clearing the workspace does not remove files already downloaded or content copied to the system clipboard. Clear those separately on a shared device.',
      ],
    ],
  },
  {
    path: '/terms/',
    name: 'Terms of use',
    title: 'Terms of Use – File Processing and Calculator Limits',
    description:
      'Read the conditions for using the free tools, including file permissions, result verification, browser limits and responsibility for downloads.',
    sections: [
      [
        'Using the tools',
        'Use these tools only for lawful tasks and with material you have permission to process. You remain responsible for what you submit to another service.',
      ],
      [
        'Keep the original',
        'Save a backup before editing. Compression may reduce detail, transparency may change and metadata may be removed. An interrupted session can discard work that you have not downloaded.',
      ],
      [
        'Results and availability',
        'The tools are provided free of charge. Results depend on the browser, input and selected settings. Check every result before relying on it. A successful check does not guarantee acceptance by any organisation.',
      ],
    ],
  },
  {
    path: '/accessibility/',
    name: 'Accessibility',
    title: 'Accessibility – Keyboard Navigation and Tool Controls',
    description:
      'Use Sarkari247 with a keyboard, change the colour theme, edit crop values without dragging and find alternatives to file drag and drop.',
    sections: [
      [
        'Find a tool with a keyboard',
        'Use Ctrl+K or Command+K to search the current category or switch tools from an open workspace. On the homepage, Enter opens a single match or focuses the first of several results. In the tool switcher use the arrow keys and Enter. Escape closes the switcher or clears a search.',
      ],
      [
        'Choose files and adjust images',
        'Use Choose a file instead of dragging a file. For cropping, enter pixel values in the fields. Focus the rotation slider and use the arrow keys for small changes.',
      ],
      [
        'Reading and display',
        'Use the theme control in the header to switch between light and dark colours. Browser zoom can enlarge the interface. The guides are readable without JavaScript, but interactive tools require it.',
      ],
    ],
  },
  {
    path: '/workflows/',
    name: 'Tool workflows',
    title: 'Step-by-Step Guides for Photos, PDFs and Online Forms',
    description:
      'Follow worked examples for photo uploads, searchable scans, PDF forms, document order, age cut-offs, percentages and character limits.',
    sections: [
      [
        'Prepare an application photo',
        'Choose Prepare a photo in Quick workflows. Crop to 3:4 for a 300 × 400 photo, enter the dimensions and maximum KB from your form and choose Prepare & check image. Fit & pad keeps the whole selection. Check the downloaded file against the form rules.',
      ],
      [
        'Keep a signature readable',
        'Crop empty margins without cutting through the strokes. Straighten the baseline and review the corners. If the form requires JPEG, choose a white background. Inspect thin lines at the final size before submitting.',
      ],
      [
        'Combine a cover letter and certificates',
        'Open Merge PDF and add the cover letter first. Check the automatic previews and make sure that each certificate is upright. Reorder pages in the organizer if needed. Add page numbers after the order is final, then open the downloaded copy to check that the last certificate is present.',
      ],
      [
        'Turn phone photos into one PDF',
        'Rotate photos so the text reads upright and crop out the surrounding desk. In Images to PDF, put the photos in reading order and select Fit entire image to keep all four corners. Inspect small print and stamps before submitting.',
      ],
      [
        'Fit text into a character limit',
        'Count your draft first so you can see how far over the limit it is. Clean extra spaces and blank lines. Compare the new character count with the original and undo if formatting changed the meaning.',
      ],
    ],
  },
];
