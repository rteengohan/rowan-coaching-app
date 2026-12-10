import {describe,it,expect,vi,afterEach} from "vitest";
import {cleanup, render,screen} from "@testing-library/react";
import {MemoryRouter, Route, Routes} from "react-router-dom";
import {Home} from "../../src/pages/Home";
import {readFileSync} from "node:fs";

const auth = vi.hoisted(()=>({status:"signed_in", userId:"owner"}));
vi.mock("../../src/auth/AuthProvider.tsx",()=>({useAuth:()=>auth}));
vi.mock("../../src/demo/useDemo.ts",()=>({useDemo:()=>({store:{}})}));
afterEach(cleanup);
const launch=()=>render(<MemoryRouter initialEntries={["/?source=pwa"]}><Routes>
  <Route path="/" element={<Home/>}/><Route path="/app" element={<p>Open training</p>}/>
  <Route path="/auth/sign-in" element={<p>Open login</p>}/>
</Routes></MemoryRouter>);
describe("installed phone launch",()=>{
  it("returns the signed-in owner to training",()=>{
    auth.status="signed_in"; launch(); expect(screen.getByText("Open training")).toBeTruthy();
  });
  it("asks a signed-out visitor to sign in",()=>{
    auth.status="signed_out"; launch(); expect(screen.getByText("Open login")).toBeTruthy();
  });
  it("doesn't display the classroom sample while a session loads",()=>{
    auth.status="loading";launch();expect(screen.getByRole("status").textContent).toMatch(/calendar/);
  });
});
it("limits the risk reviewer to read-only research and no shell or messaging",()=>{
  const src=readFileSync(".claude/agents/business-risk-reviewer.md","utf8");
  expect(src.match(/^tools: (.+)$/m)?.[1]).toEqual("Read, Glob, Grep, WebFetch, WebSearch");
  expect(src).toContain("licensed local counsel");
});
