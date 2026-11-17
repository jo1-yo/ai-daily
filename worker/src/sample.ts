import type { Digest } from './types';

/** Fictional sample issue for previewing templates locally (POST /api/admin/seed-sample, DEV_ECHO_CODE=1 only). */
export function sampleDigest(date: string): Digest {
  return {
    date,
    title: 'Sample: a new video model opens its API; Chinese labs cut prices',
    intro: 'This is a sample issue for layout preview. Every item below is fictional. Real issues are compiled by Claude from the day\'s news.',
    sections: [
      {
        heading: 'AI Models & Research',
        items: [
          {
            title: 'A lab ships a new reasoning model with half the long-context cost',
            summary: 'The company says inference at 1M context costs 50% less than the previous generation. The API is open today.',
            takeaway: 'Long-document and whole-repo apps just got cheaper to build. Try it on the free tier first.',
            source_url: 'https://example.com/blog/new-model',
            source_date: date,
            try_url: 'https://example.com/playground',
          },
        ],
      },
      {
        heading: 'AI Video & Creative Tools',
        items: [
          {
            title: 'A video generator adds character consistency',
            summary: 'Upload a reference image to lock a character\'s look across shots. Open beta for creators.',
            takeaway: 'If you make AI short films, this is the feature to test this week.',
            source_url: 'https://example.com/news/video-consistency',
            source_date: date,
            try_url: 'https://example.com/try',
          },
          {
            title: 'A Chinese platform launches an AI soundtrack API',
            summary: 'Generates up to 30 seconds of background music matched to the mood of a clip, billed per second.',
            takeaway: 'One more step of the video pipeline you can automate.',
            source_url: 'https://example.com/cn/music-api',
            source_date: date,
          },
        ],
      },
      {
        heading: 'Startups & Funding',
        items: [
          {
            title: 'An agent-infrastructure startup raises a Series A',
            summary: 'Amount undisclosed; two top-tier funds led. The company is under a year old.',
            takeaway: 'Agent infra is still where the money is. Early teams win by naming who pays, not by the stack.',
            source_url: 'https://example.com/funding/agent-infra',
            source_date: date,
          },
        ],
      },
      {
        heading: 'Policy',
        items: [
          {
            title: 'Draft rules would require labels on AI-generated images and video',
            summary: 'The proposal asks for visible labels plus metadata watermarks, open for comment.',
            takeaway: 'If you publish AI visuals, expect labeling to become a hard requirement.',
            source_url: 'https://example.com/policy/ai-label',
            source_date: date,
          },
        ],
      },
    ],
  };
}
