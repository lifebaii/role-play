export interface BundledCharacter {
  id: string
  json: string
  image: string
  since: number
  /** 仅需要向已安装用户推送内容更新的内置角色填写。 */
  revision?: number
  /** 没有安装修订标记的旧版本内容指纹（排除用户本地头像）。 */
  legacyHashes?: readonly string[]
  /** 即使修订标记已被写过，仍可精确识别的旧版默认内容特征。 */
  legacyRepairs?: readonly {
    requiredRegexNames: readonly string[]
    requiredFirstMesSnippets: readonly string[]
  }[]
}

export const bundledCharacters: readonly BundledCharacter[] = [
  {
    id: 'bundled-character-adis-lite-preview-v1',
    json: '1/v1.96万神的亚狄斯Lite•Preview.json',
    image: '1/v1.96万神的亚狄斯Lite•Preview.webp',
    since: 1,
  },
  {
    id: 'bundled-character-release-that-witch-v1',
    json: '1/放开那个女巫.json',
    image: '1/放开那个女巫.webp',
    since: 1,
  },
  {
    id: 'bundled-character-spring-qingxi-v1',
    json: '1/春暖江南：清溪春信.json',
    image: '1/春暖江南：清溪春信.webp',
    since: 2,
    revision: 2,
    // 2026-12-22 首次发布版本的未修改内容指纹：用于老用户升级时自动换成逐人对白配色版本。
    legacyHashes: ['b9c49f46-33775'],
    legacyRepairs: [
      {
        requiredRegexNames: ['对话高亮', '姓名高亮'],
        requiredFirstMesSnippets: ['\n“哎，到了？”'],
      },
    ],
  },
]
