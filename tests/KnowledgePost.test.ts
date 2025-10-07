import { describe, it, expect, beforeEach } from "vitest";
import { stringUtf8CV, uintCV, buffCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_HASH = 101;
const ERR_INVALID_TITLE = 102;
const ERR_INVALID_DESCRIPTION = 103;
const ERR_INVALID_METADATA = 104;
const ERR_POST_ALREADY_EXISTS = 105;
const ERR_POST_NOT_FOUND = 106;
const ERR_INVALID_POST_TYPE = 113;
const ERR_INVALID_CATEGORY = 110;
const ERR_INVALID_REGION = 111;
const ERR_INVALID_CROP = 112;
const ERR_MAX_POSTS_EXCEEDED = 115;
const ERR_INVALID_UPDATE_PARAM = 116;
const ERR_INVALID_AUTHORITY = 118;
const ERR_INVALID_MIN_STAKE = 119;

interface Metadata {
  category: string;
  region: string;
  crop: string;
}

interface Post {
  hash: Uint8Array;
  title: string;
  description: string;
  metadata: Metadata;
  timestamp: number;
  creator: string;
  postType: string;
  status: boolean;
}

interface PostUpdate {
  updateTitle: string;
  updateDescription: string;
  updateMetadata: Metadata;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class KnowledgePostMock {
  state: {
    nextPostId: number;
    maxPosts: number;
    minStakeRequired: number;
    authorityContract: string | null;
    postFee: number;
    posts: Map<number, Post>;
    postUpdates: Map<number, PostUpdate>;
    postsByHash: Map<string, number>;
  } = {
    nextPostId: 0,
    maxPosts: 100000,
    minStakeRequired: 100,
    authorityContract: null,
    postFee: 50,
    posts: new Map(),
    postUpdates: new Map(),
    postsByHash: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  authorities: Set<string> = new Set(["ST1TEST"]);
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextPostId: 0,
      maxPosts: 100000,
      minStakeRequired: 100,
      authorityContract: null,
      postFee: 50,
      posts: new Map(),
      postUpdates: new Map(),
      postsByHash: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.authorities = new Set(["ST1TEST"]);
    this.stxTransfers = [];
  }

  isVerifiedAuthority(principal: string): Result<boolean> {
    return { ok: true, value: this.authorities.has(principal) };
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setPostFee(newFee: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.postFee = newFee;
    return { ok: true, value: true };
  }

  createPost(
    hash: Uint8Array,
    title: string,
    description: string,
    metadata: Metadata,
    postType: string
  ): Result<number> {
    if (this.state.nextPostId >= this.state.maxPosts) return { ok: false, value: ERR_MAX_POSTS_EXCEEDED };
    if (hash.length !== 32) return { ok: false, value: ERR_INVALID_HASH };
    if (!title || title.length > 100) return { ok: false, value: ERR_INVALID_TITLE };
    if (!description || description.length > 500) return { ok: false, value: ERR_INVALID_DESCRIPTION };
    if (!metadata.category || metadata.category.length > 50) return { ok: false, value: ERR_INVALID_CATEGORY };
    if (!metadata.region || metadata.region.length > 50) return { ok: false, value: ERR_INVALID_REGION };
    if (!metadata.crop || metadata.crop.length > 50) return { ok: false, value: ERR_INVALID_CROP };
    if (!["tip", "question", "article"].includes(postType)) return { ok: false, value: ERR_INVALID_POST_TYPE };
    if (!this.isVerifiedAuthority(this.caller).value) return { ok: false, value: ERR_NOT_AUTHORIZED };
    const hashStr = hash.toString();
    if (this.state.postsByHash.has(hashStr)) return { ok: false, value: ERR_POST_ALREADY_EXISTS };
    if (!this.state.authorityContract) return { ok: false, value: ERR_INVALID_AUTHORITY };

    this.stxTransfers.push({ amount: this.state.postFee, from: this.caller, to: this.state.authorityContract });

    const id = this.state.nextPostId;
    const post: Post = {
      hash,
      title,
      description,
      metadata,
      timestamp: this.blockHeight,
      creator: this.caller,
      postType,
      status: true,
    };
    this.state.posts.set(id, post);
    this.state.postsByHash.set(hashStr, id);
    this.state.nextPostId++;
    return { ok: true, value: id };
  }

  getPost(id: number): Post | null {
    return this.state.posts.get(id) || null;
  }

  updatePost(id: number, updateTitle: string, updateDescription: string, updateMetadata: Metadata): Result<boolean> {
    const post = this.state.posts.get(id);
    if (!post) return { ok: false, value: false };
    if (post.creator !== this.caller) return { ok: false, value: false };
    if (!updateTitle || updateTitle.length > 100) return { ok: false, value: false };
    if (!updateDescription || updateDescription.length > 500) return { ok: false, value: false };
    if (!updateMetadata.category || updateMetadata.category.length > 50) return { ok: false, value: false };
    if (!updateMetadata.region || updateMetadata.region.length > 50) return { ok: false, value: false };
    if (!updateMetadata.crop || updateMetadata.crop.length > 50) return { ok: false, value: false };

    const updated: Post = {
      ...post,
      title: updateTitle,
      description: updateDescription,
      metadata: updateMetadata,
      timestamp: this.blockHeight,
    };
    this.state.posts.set(id, updated);
    this.state.postUpdates.set(id, {
      updateTitle,
      updateDescription,
      updateMetadata,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  getPostCount(): Result<number> {
    return { ok: true, value: this.state.nextPostId };
  }

  checkPostExistence(hash: Uint8Array): Result<boolean> {
    return { ok: true, value: this.state.postsByHash.has(hash.toString()) };
  }
}

describe("KnowledgePost", () => {
  let contract: KnowledgePostMock;

  beforeEach(() => {
    contract = new KnowledgePostMock();
    contract.reset();
  });

  it("creates a post successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const metadata = { category: "pest", region: "north", crop: "wheat" };
    const result = contract.createPost(hash, "Title1", "Desc1", metadata, "tip");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);

    const post = contract.getPost(0);
    expect(post?.title).toBe("Title1");
    expect(post?.description).toBe("Desc1");
    expect(post?.metadata).toEqual(metadata);
    expect(post?.postType).toBe("tip");
    expect(contract.stxTransfers).toEqual([{ amount: 50, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects duplicate post hashes", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const metadata = { category: "pest", region: "north", crop: "wheat" };
    contract.createPost(hash, "Title1", "Desc1", metadata, "tip");
    const result = contract.createPost(hash, "Title2", "Desc2", metadata, "question");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_POST_ALREADY_EXISTS);
  });

  it("rejects non-authorized caller", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2FAKE";
    contract.authorities = new Set();
    const hash = new Uint8Array(32).fill(1);
    const metadata = { category: "pest", region: "north", crop: "wheat" };
    const result = contract.createPost(hash, "Title", "Desc", metadata, "tip");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects post creation without authority contract", () => {
    const hash = new Uint8Array(32).fill(1);
    const metadata = { category: "pest", region: "north", crop: "wheat" };
    const result = contract.createPost(hash, "Title", "Desc", metadata, "tip");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_AUTHORITY);
  });

  it("rejects invalid hash", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(31).fill(1);
    const metadata = { category: "pest", region: "north", crop: "wheat" };
    const result = contract.createPost(hash, "Title", "Desc", metadata, "tip");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_HASH);
  });

  it("rejects invalid title", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const metadata = { category: "pest", region: "north", crop: "wheat" };
    const result = contract.createPost(hash, "", "Desc", metadata, "tip");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_TITLE);
  });

  it("rejects invalid post type", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const metadata = { category: "pest", region: "north", crop: "wheat" };
    const result = contract.createPost(hash, "Title", "Desc", metadata, "invalid");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_POST_TYPE);
  });

  it("updates a post successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const metadata = { category: "pest", region: "north", crop: "wheat" };
    contract.createPost(hash, "OldTitle", "OldDesc", metadata, "tip");
    const newMetadata = { category: "drought", region: "south", crop: "corn" };
    const result = contract.updatePost(0, "NewTitle", "NewDesc", newMetadata);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const post = contract.getPost(0);
    expect(post?.title).toBe("NewTitle");
    expect(post?.description).toBe("NewDesc");
    expect(post?.metadata).toEqual(newMetadata);
    const update = contract.state.postUpdates.get(0);
    expect(update?.updateTitle).toBe("NewTitle");
    expect(update?.updateDescription).toBe("NewDesc");
    expect(update?.updateMetadata).toEqual(newMetadata);
    expect(update?.updater).toBe("ST1TEST");
  });

  it("rejects update for non-existent post", () => {
    contract.setAuthorityContract("ST2TEST");
    const metadata = { category: "pest", region: "north", crop: "wheat" };
    const result = contract.updatePost(99, "NewTitle", "NewDesc", metadata);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-creator", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const metadata = { category: "pest", region: "north", crop: "wheat" };
    contract.createPost(hash, "Title", "Desc", metadata, "tip");
    contract.caller = "ST3FAKE";
    const result = contract.updatePost(0, "NewTitle", "NewDesc", metadata);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets post fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setPostFee(100);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.postFee).toBe(100);
    const hash = new Uint8Array(32).fill(1);
    const metadata = { category: "pest", region: "north", crop: "wheat" };
    contract.createPost(hash, "Title", "Desc", metadata, "tip");
    expect(contract.stxTransfers).toEqual([{ amount: 100, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects post fee change without authority contract", () => {
    const result = contract.setPostFee(100);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct post count", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash1 = new Uint8Array(32).fill(1);
    const hash2 = new Uint8Array(32).fill(2);
    const metadata = { category: "pest", region: "north", crop: "wheat" };
    contract.createPost(hash1, "Title1", "Desc1", metadata, "tip");
    contract.createPost(hash2, "Title2", "Desc2", metadata, "question");
    const result = contract.getPostCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks post existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const metadata = { category: "pest", region: "north", crop: "wheat" };
    contract.createPost(hash, "Title", "Desc", metadata, "tip");
    const result = contract.checkPostExistence(hash);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const fakeHash = new Uint8Array(32).fill(3);
    const result2 = contract.checkPostExistence(fakeHash);
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("rejects post creation with empty title", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const metadata = { category: "pest", region: "north", crop: "wheat" };
    const result = contract.createPost(hash, "", "Desc", metadata, "tip");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_TITLE);
  });

  it("rejects post creation with max posts exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxPosts = 1;
    const hash1 = new Uint8Array(32).fill(1);
    const metadata = { category: "pest", region: "north", crop: "wheat" };
    contract.createPost(hash1, "Title1", "Desc1", metadata, "tip");
    const hash2 = new Uint8Array(32).fill(2);
    const result = contract.createPost(hash2, "Title2", "Desc2", metadata, "question");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_POSTS_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });

  it("rejects invalid authority contract", () => {
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});