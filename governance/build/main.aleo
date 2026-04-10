program manifold_gov.aleo;

record GovToken:
    owner as address.private;
    amount as u64.private;

struct Proposal:
    id as field;
    proposer as address;
    param_type as u8;
    new_value as u64;
    votes_for as u64;
    votes_against as u64;
    status as u8;
    deadline as u64;

mapping proposals:
    key as field.public;
    value as Proposal.public;

mapping gov_params:
    key as u8.public;
    value as u64.public;

mapping total_supply:
    key as u8.public;
    value as u64.public;

mapping voter_record:
    key as field.public;
    value as boolean.public;

function initialize:
    assert.eq self.caller aleo12zz8gkxwgnqfhyaryyauvvsyvw0mnfzs2eu6scrt5jsv2f9klqxqcsa9sd;
    async initialize into r0;
    output r0 as manifold_gov.aleo/initialize.future;

finalize initialize:
    set 200u64 into gov_params[1u8];
    set 2880u64 into gov_params[2u8];
    set 10000000u64 into gov_params[3u8];
    set 0u64 into total_supply[0u8];

function mint_gov:
    input r0 as address.private;
    input r1 as u64.private;
    assert.eq self.caller aleo12zz8gkxwgnqfhyaryyauvvsyvw0mnfzs2eu6scrt5jsv2f9klqxqcsa9sd;
    gt r1 0u64 into r2;
    assert.eq r2 true;
    cast r0 r1 into r3 as GovToken.record;
    async mint_gov r1 into r4;
    output r3 as GovToken.record;
    output r4 as manifold_gov.aleo/mint_gov.future;

finalize mint_gov:
    input r0 as u64.public;
    get.or_use total_supply[0u8] 0u64 into r1;
    add r1 r0 into r2;
    set r2 into total_supply[0u8];

function transfer_gov:
    input r0 as GovToken.record;
    input r1 as address.private;
    input r2 as u64.private;
    gte r0.amount r2 into r3;
    assert.eq r3 true;
    gt r2 0u64 into r4;
    assert.eq r4 true;
    sub r0.amount r2 into r5;
    cast r0.owner r5 into r6 as GovToken.record;
    cast r1 r2 into r7 as GovToken.record;
    output r6 as GovToken.record;
    output r7 as GovToken.record;

function create_proposal:
    input r0 as field.public;
    input r1 as u8.public;
    input r2 as u64.public;
    input r3 as u64.public;
    gte r1 1u8 into r4;
    assert.eq r4 true;
    lte r1 3u8 into r5;
    assert.eq r5 true;
    async create_proposal r0 self.caller r1 r2 r3 into r6;
    output r6 as manifold_gov.aleo/create_proposal.future;

finalize create_proposal:
    input r0 as field.public;
    input r1 as address.public;
    input r2 as u8.public;
    input r3 as u64.public;
    input r4 as u64.public;
    contains proposals[r0] into r5;
    assert.eq r5 false;
    cast block.height into r6 as u64;
    gt r4 r6 into r7;
    assert.eq r7 true;
    cast r0 r1 r2 r3 0u64 0u64 0u8 r4 into r8 as Proposal;
    set r8 into proposals[r0];

function vote:
    input r0 as field.public;
    input r1 as boolean.public;
    input r2 as GovToken.record;
    gt r2.amount 0u64 into r3;
    assert.eq r3 true;
    cast r2.owner r2.amount into r4 as GovToken.record;
    async vote r0 r2.owner r2.amount r1 into r5;
    output r4 as GovToken.record;
    output r5 as manifold_gov.aleo/vote.future;

finalize vote:
    input r0 as field.public;
    input r1 as address.public;
    input r2 as u64.public;
    input r3 as boolean.public;
    get proposals[r0] into r4;
    assert.eq r4.status 0u8;
    cast block.height into r5 as u64;
    lte r5 r4.deadline into r6;
    assert.eq r6 true;
    hash.bhp256 r0 into r7 as field;
    hash.bhp256 r1 into r8 as field;
    add r7 r8 into r9;
    get.or_use voter_record[r9] false into r10;
    assert.eq r10 false;
    set true into voter_record[r9];
    branch.eq r3 false to end_then_0_0;
    add r4.votes_for r2 into r11;
    cast r4.id r4.proposer r4.param_type r4.new_value r11 r4.votes_against r4.status r4.deadline into r12 as Proposal;
    set r12 into proposals[r0];
    branch.eq true true to end_otherwise_0_1;
    position end_then_0_0;
    add r4.votes_against r2 into r13;
    cast r4.id r4.proposer r4.param_type r4.new_value r4.votes_for r13 r4.status r4.deadline into r14 as Proposal;
    set r14 into proposals[r0];
    position end_otherwise_0_1;

function end_proposal:
    input r0 as field.public;
    async end_proposal r0 into r1;
    output r1 as manifold_gov.aleo/end_proposal.future;

finalize end_proposal:
    input r0 as field.public;
    get proposals[r0] into r1;
    assert.eq r1.status 0u8;
    cast block.height into r2 as u64;
    gt r2 r1.deadline into r3;
    assert.eq r3 true;
    add r1.votes_for r1.votes_against into r4;
    gte r4 1000u64 into r5;
    gt r1.votes_for r1.votes_against into r6;
    and r5 r6 into r7;
    branch.eq r7 false to end_then_0_2;
    set r1.new_value into gov_params[r1.param_type];
    cast r1.id r1.proposer r1.param_type r1.new_value r1.votes_for r1.votes_against 1u8 r1.deadline into r8 as Proposal;
    set r8 into proposals[r0];
    branch.eq true true to end_otherwise_0_3;
    position end_then_0_2;
    cast r1.id r1.proposer r1.param_type r1.new_value r1.votes_for r1.votes_against 2u8 r1.deadline into r9 as Proposal;
    set r9 into proposals[r0];
    position end_otherwise_0_3;

constructor:
    assert.eq edition 0u16;
