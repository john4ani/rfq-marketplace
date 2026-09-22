import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { ProfileService } from '../../core/profiles/profile.service';
import { SeapCriteriaHandoffService } from '../../core/seap/seap-criteria-handoff.service';
import { SeapService } from '../../core/seap/seap.service';
import { SeapMatchAssistantComponent } from './seap-match-assistant.component';
import { SeapOnboardingChatComponent } from './seap-onboarding-chat.component';

@Component({ template: '' })
class FeedStub {}

describe('SeapOnboardingChatComponent (/seap/match wrapper)', () => {
  function setup(description = '') {
    const matchTenders = vi.fn().mockReturnValue(of({
      clarificationNeeded: false, clarificationQuestion: null,
      extractedCpvPrefixes: ['45233000'], extractedCountyCodes: ['IS'], extractedCounties: ['Iași'],
      summaryText: null, provider: 'OpenAI', model: 'test', promptVersion: 'test', inputTokens: 1, outputTokens: 1
    }));
    const saveMatchProfile = vi.fn();
    TestBed.configureTestingModule({
      imports: [SeapOnboardingChatComponent],
      providers: [
        provideRouter([{ path: 'seap/tenders', component: FeedStub }]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(description ? { description } : {}) } } },
        {
          provide: SeapService,
          useValue: {
            matchTenderAvailability: vi.fn().mockReturnValue(of({ enabled: true, modelAvailable: true })),
            matchTenders, saveMatchProfile
          }
        },
        { provide: ProfileService, useValue: { getMyCompanies: vi.fn().mockReturnValue(of([{ id: 'company-1', name: 'SC Test', role: 'Proprietar' }])) } }
      ]
    });
    const fixture = TestBed.createComponent(SeapOnboardingChatComponent);
    fixture.detectChanges();
    const assistant = fixture.debugElement.query(By.directive(SeapMatchAssistantComponent))
      .componentInstance as SeapMatchAssistantComponent;
    return { fixture, component: fixture.componentInstance, assistant, matchTenders, saveMatchProfile };
  }

  it('renders the shared assistant with the company context and the deep-linked description', () => {
    const { assistant, matchTenders } = setup('Căutăm licitații pentru lucrări de drumuri și poduri.');

    expect(assistant).toBeTruthy();
    expect(assistant.companyId()).toBe('company-1');
    expect(assistant.initialDescription()).toContain('drumuri');
    expect(matchTenders).toHaveBeenCalledWith(expect.stringContaining('drumuri'), []);
  });

  it('hands the accepted criteria to the feed transiently and never writes the profile', () => {
    const { component, saveMatchProfile } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const handoff = TestBed.inject(SeapCriteriaHandoffService);

    component.openResults({ cpvPrefixes: ['45233000'], counties: ['Cluj'] });

    expect(navigate).toHaveBeenCalledWith(['/seap/tenders']);
    // Single consumption: the feed takes the criteria once; nothing is persisted and nothing is saved.
    expect(handoff.consume()).toEqual({ cpvPrefixes: ['45233000'], counties: ['Cluj'] });
    expect(handoff.consume()).toBeNull();
    expect(saveMatchProfile).not.toHaveBeenCalled();
  });

  it('opens the feed when the manual filters are preferred', () => {
    const { component } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    component.openFeed();

    expect(navigate).toHaveBeenCalledWith(['/seap/tenders']);
  });
});