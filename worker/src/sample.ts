import type { Digest } from './types';

/** 本地预览模板用的示例日报（仅 DEV_ECHO_CODE=1 时可通过 /api/admin/seed-sample 写入）。内容为虚构示例。 */
export function sampleDigest(date: string): Digest {
  return {
    date,
    title: '示例：新一代视频模型开放 API，国内多家大模型降价',
    intro: '这是一期用于预览排版的示例日报，条目均为虚构。正式日报由 Claude 搜索当天新闻生成。',
    sections: [
      {
        heading: 'AI 模型与研究',
        items: [
          {
            title: '某实验室发布新一代推理模型，长上下文成本下降一半',
            summary: '官方博客称新模型在 1M 上下文下的推理成本比上一代低 50%，API 即日开放。',
            takeaway: '做长文档、代码库级别应用的门槛又低了一截；学生项目可以先在免费额度里试。',
            source_url: 'https://example.com/blog/new-model',
            source_date: date,
            try_url: 'https://example.com/playground',
          },
        ],
      },
      {
        heading: 'AI 视频 / 创意工具',
        items: [
          {
            title: '某视频生成工具上线角色一致性功能',
            summary: '新功能允许上传参考图锁定角色外观，跨镜头保持一致，面向创作者开放测试。',
            takeaway: '对做 AI 短片的人是刚需；可以拿来试试角色跨镜头能不能稳住。',
            source_url: 'https://example.com/news/video-consistency',
            source_date: date,
            try_url: 'https://example.com/try',
          },
          {
            title: '国内某平台推出 AI 配乐 API',
            summary: '支持按画面情绪自动生成 30 秒以内的背景音乐，按秒计费。',
            takeaway: '视频工作流里配乐环节可以自动化了。',
            source_url: 'https://example.com/cn/music-api',
            source_date: date,
          },
        ],
      },
      {
        heading: '创业与融资',
        items: [
          {
            title: '一家做 Agent 基础设施的公司完成 A 轮',
            summary: '融资金额未披露，投资方包括两家头部美元基金。公司成立不到一年。',
            takeaway: 'Agent 基建仍是热钱方向；早期团队讲清楚「谁付钱」比技术栈更重要。',
            source_url: 'https://example.com/funding/agent-infra',
            source_date: date,
          },
        ],
      },
      {
        heading: '政策与监管',
        items: [
          {
            title: '某国发布 AI 生成内容标识新规征求意见稿',
            summary: '要求 AI 生成的图片与视频加显式标识，并保留元数据水印。',
            takeaway: '用 AI 做图做视频发到平台的，要留意标识要求会变成硬规定。',
            source_url: 'https://example.com/policy/ai-label',
            source_date: date,
          },
        ],
      },
    ],
  };
}
