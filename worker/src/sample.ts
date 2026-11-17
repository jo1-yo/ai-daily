import type { Digest } from './types';
import type { Lang } from './i18n';

/** Fictional sample issues for previewing templates locally (POST /api/admin/seed-sample, DEV_ECHO_CODE=1 only). */
export function sampleDigest(lang: Lang, date: string): Digest {
  if (lang === 'zh') {
    return {
      lang,
      date,
      title: '示例：新一代视频模型开放 API，国内多家大模型降价',
      intro: '新一代视频模型把角色一致性做成了默认能力；国内三家实验室同日降价，长上下文应用的门槛继续下降。',
      sections: [
        {
          heading: 'AI 模型与研究',
          items: [
            {
              title: '某实验室发布新一代推理模型，长上下文成本下降一半',
              summary: '官方博客称新模型在 1M 上下文下的推理成本比上一代低 50%，API 即日开放。',
              takeaway: '做长文档、代码库级别应用的门槛又低了一截；可以先在免费额度里试。',
              source_url: 'https://example.com/blog/new-model',
              source_date: date,
              try_url: 'https://example.com/playground',
            },
          ],
        },
        {
          heading: 'AI 视频与创意工具',
          items: [
            {
              title: '某视频生成工具上线角色一致性功能',
              summary: '上传参考图锁定角色外观，跨镜头保持一致，面向创作者开放测试。',
              takeaway: '做 AI 短片的人这周值得试一下。',
              source_url: 'https://example.com/news/video-consistency',
              source_date: date,
              try_url: 'https://example.com/try',
            },
          ],
        },
        {
          heading: '政策与监管',
          items: [
            {
              title: '某国发布 AI 生成内容标识新规征求意见稿',
              summary: '要求 AI 生成的图片与视频加显式标识，并保留元数据水印。',
              takeaway: '用 AI 做图做视频发到平台的，标识要求会变成硬规定。',
              source_url: 'https://example.com/policy/ai-label',
              source_date: date,
            },
          ],
        },
      ],
    };
  }
  return {
    lang,
    date,
    title: 'Sample: a new video model opens its API; Chinese labs cut prices',
    intro: 'Character consistency is becoming a default feature of video models, and three Chinese labs cut prices on the same day. Long-context apps keep getting cheaper to build.',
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
            summary: "Upload a reference image to lock a character's look across shots. Open beta for creators.",
            takeaway: 'If you make AI short films, this is the feature to test this week.',
            source_url: 'https://example.com/news/video-consistency',
            source_date: date,
            try_url: 'https://example.com/try',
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
